import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import path from "node:path";
import type { SdkMailSendPayload } from "./schema.ts";
import { toEmailArray } from "./schema.ts";

const defaultDbPath = path.resolve(process.cwd(), "sandgrid.db");

export type MessageSummary = {
  id: string;
  fromEmail: string;
  subject: string | null;
  read: boolean;
  status: string;
  receivedAt: string;
};

export type MessageDetail = {
  id: string;
  requestId: string;
  fromEmail: string;
  replyTo: string | null;
  subject: string | null;
  read: boolean;
  textBody: string | null;
  htmlBody: string | null;
  payloadJson: string;
  status: string;
  receivedAt: string;
  recipients: Array<{ email: string; type: "to" | "cc" | "bcc" }>;
};

export type MessageRaw = {
  id: string;
  requestId: string;
  payloadJson: string;
  receivedAt: string;
};

export type WebhookConfig = {
  targetUrl: string | null;
  authHeader: string | null;
  enabled: boolean;
  timeoutMs: number;
  updatedAt: string;
};

export type EventRecord = {
  id: string;
  messageId: string;
  recipientEmail: string;
  eventType: string;
  sgEventId: string;
  sgMessageId: string;
  timestamp: number;
  eventPayloadJson: string;
  source: string;
  createdAt: string;
};

export type WebhookDeliveryRecord = {
  id: string;
  eventId: string;
  messageId: string | null;
  attempt: number;
  statusCode: number | null;
  success: boolean;
  responseBody: string | null;
  error: string | null;
  attemptedAt: string;
};

export class SandgridDatabase {
  private readonly db: Database.Database;

  constructor(dbPath = defaultDbPath) {
    this.db = new Database(dbPath);
    this.db.pragma("journal_mode = WAL");
    this.migrate();
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        from_email TEXT NOT NULL,
        reply_to TEXT,
        subject TEXT,
        read INTEGER NOT NULL DEFAULT 0,
        payload_json TEXT NOT NULL,
        html_body TEXT,
        text_body TEXT,
        status TEXT NOT NULL,
        received_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS recipients (
        id TEXT PRIMARY KEY,
        message_id TEXT NOT NULL,
        email TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('to', 'cc', 'bcc')),
        FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_messages_received_at ON messages(received_at DESC);
      CREATE INDEX IF NOT EXISTS idx_recipients_message_id ON recipients(message_id);

      CREATE TABLE IF NOT EXISTS events (
        id TEXT PRIMARY KEY,
        message_id TEXT NOT NULL,
        recipient_email TEXT NOT NULL,
        event_type TEXT NOT NULL,
        sg_event_id TEXT NOT NULL,
        sg_message_id TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        event_payload_json TEXT NOT NULL,
        source TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS webhook_config (
        id INTEGER PRIMARY KEY CHECK(id = 1),
        target_url TEXT,
        auth_header TEXT,
        enabled INTEGER NOT NULL DEFAULT 0,
        timeout_ms INTEGER NOT NULL DEFAULT 5000,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS webhook_deliveries (
        id TEXT PRIMARY KEY,
        event_id TEXT NOT NULL,
        attempt INTEGER NOT NULL,
        status_code INTEGER,
        success INTEGER NOT NULL,
        response_body TEXT,
        error TEXT,
        attempted_at TEXT NOT NULL,
        FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_events_message_id ON events(message_id);
      CREATE INDEX IF NOT EXISTS idx_deliveries_event_id ON webhook_deliveries(event_id);
    `);

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT OR IGNORE INTO webhook_config (id, target_url, auth_header, enabled, timeout_ms, updated_at)
          VALUES (1, NULL, NULL, 0, 5000, ?)
        `,
      )
      .run(now);
  }

  insertCapturedMessage(payload: SdkMailSendPayload): { id: string; requestId: string } {
    const id = randomUUID();
    const requestId = randomUUID();
    const receivedAt = new Date().toISOString();

    const insertMessage = this.db.prepare(`
      INSERT INTO messages (
        id, request_id, from_email, reply_to, subject, read, payload_json, html_body, text_body, status, received_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertRecipient = this.db.prepare(`
      INSERT INTO recipients (id, message_id, email, type)
      VALUES (?, ?, ?, ?)
    `);

    const transaction = this.db.transaction(() => {
      insertMessage.run(
        id,
        requestId,
        payload.from,
        payload.replyTo ?? null,
        payload.subject ?? null,
        0,
        JSON.stringify(payload),
        payload.html ?? null,
        payload.text ?? null,
        "captured",
        receivedAt,
      );

      for (const email of toEmailArray(payload.to)) {
        insertRecipient.run(randomUUID(), id, email, "to");
      }
      for (const email of toEmailArray(payload.cc)) {
        insertRecipient.run(randomUUID(), id, email, "cc");
      }
      for (const email of toEmailArray(payload.bcc)) {
        insertRecipient.run(randomUUID(), id, email, "bcc");
      }
    });

    transaction();
    return { id, requestId };
  }

  listMessages(limit = 50): MessageSummary[] {
    const statement = this.db.prepare(`
      SELECT id, from_email as fromEmail, subject, read, status, received_at as receivedAt
      FROM messages
      ORDER BY received_at DESC
      LIMIT ?
    `);

    const rows = statement.all(limit) as Array<{
      id: string;
      fromEmail: string;
      subject: string | null;
      read: number;
      status: string;
      receivedAt: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      fromEmail: row.fromEmail,
      subject: row.subject,
      read: row.read === 1,
      status: row.status,
      receivedAt: row.receivedAt,
    }));
  }

  getMessageById(id: string): MessageDetail | null {
    const messageStmt = this.db.prepare(`
      SELECT
        id,
        request_id as requestId,
        from_email as fromEmail,
        reply_to as replyTo,
        subject,
        read,
        text_body as textBody,
        html_body as htmlBody,
        payload_json as payloadJson,
        status,
        received_at as receivedAt
      FROM messages
      WHERE id = ?
    `);

    const recipientStmt = this.db.prepare(`
      SELECT email, type
      FROM recipients
      WHERE message_id = ?
      ORDER BY rowid ASC
    `);

    const messageRow = messageStmt.get(id) as
      | {
          id: string;
          requestId: string;
          fromEmail: string;
          replyTo: string | null;
          subject: string | null;
          read: number;
          textBody: string | null;
          htmlBody: string | null;
          payloadJson: string;
          status: string;
          receivedAt: string;
        }
      | undefined;
    if (!messageRow) {
      return null;
    }

    const recipients = recipientStmt.all(id) as MessageDetail["recipients"];
    return {
      id: messageRow.id,
      requestId: messageRow.requestId,
      fromEmail: messageRow.fromEmail,
      replyTo: messageRow.replyTo,
      subject: messageRow.subject,
      read: messageRow.read === 1,
      textBody: messageRow.textBody,
      htmlBody: messageRow.htmlBody,
      payloadJson: messageRow.payloadJson,
      status: messageRow.status,
      receivedAt: messageRow.receivedAt,
      recipients,
    };
  }

  markMessageRead(id: string): boolean {
    const result = this.db
      .prepare(
        `
        UPDATE messages
        SET read = 1
        WHERE id = ?
      `,
      )
      .run(id);

    return result.changes > 0;
  }

  deleteMessageById(id: string): boolean {
    const result = this.db.prepare(`DELETE FROM messages WHERE id = ?`).run(id);
    return result.changes > 0;
  }

  deleteAllMessages(): number {
    const result = this.db.prepare(`DELETE FROM messages`).run();
    return result.changes;
  }

  getMessageRawById(id: string): MessageRaw | null {
    const statement = this.db.prepare(`
      SELECT
        id,
        request_id as requestId,
        payload_json as payloadJson,
        received_at as receivedAt
      FROM messages
      WHERE id = ?
    `);

    const row = statement.get(id) as MessageRaw | undefined;
    return row ?? null;
  }

  getWebhookConfig(): WebhookConfig {
    const statement = this.db.prepare(`
      SELECT
        target_url as targetUrl,
        auth_header as authHeader,
        enabled,
        timeout_ms as timeoutMs,
        updated_at as updatedAt
      FROM webhook_config
      WHERE id = 1
    `);

    const row = statement.get() as
      | {
          targetUrl: string | null;
          authHeader: string | null;
          enabled: number;
          timeoutMs: number;
          updatedAt: string;
        }
      | undefined;

    if (!row) {
      return {
        targetUrl: null,
        authHeader: null,
        enabled: false,
        timeoutMs: 5000,
        updatedAt: new Date().toISOString(),
      };
    }

    return {
      targetUrl: row.targetUrl,
      authHeader: row.authHeader,
      enabled: row.enabled === 1,
      timeoutMs: row.timeoutMs,
      updatedAt: row.updatedAt,
    };
  }

  updateWebhookConfig(config: {
    targetUrl: string | null;
    authHeader: string | null;
    enabled: boolean;
    timeoutMs: number;
  }): WebhookConfig {
    const updatedAt = new Date().toISOString();

    this.db
      .prepare(
        `
        UPDATE webhook_config
        SET target_url = ?, auth_header = ?, enabled = ?, timeout_ms = ?, updated_at = ?
        WHERE id = 1
      `,
      )
      .run(config.targetUrl, config.authHeader, config.enabled ? 1 : 0, config.timeoutMs, updatedAt);

    return this.getWebhookConfig();
  }

  insertEvent(input: {
    messageId: string;
    recipientEmail: string;
    eventType: string;
    sgEventId: string;
    sgMessageId: string;
    timestamp: number;
    payload: unknown;
    source: string;
  }): EventRecord {
    const id = randomUUID();
    const createdAt = new Date().toISOString();

    this.db
      .prepare(
        `
        INSERT INTO events (
          id, message_id, recipient_email, event_type, sg_event_id, sg_message_id, timestamp, event_payload_json, source, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        id,
        input.messageId,
        input.recipientEmail,
        input.eventType,
        input.sgEventId,
        input.sgMessageId,
        input.timestamp,
        JSON.stringify(input.payload),
        input.source,
        createdAt,
      );

    return {
      id,
      messageId: input.messageId,
      recipientEmail: input.recipientEmail,
      eventType: input.eventType,
      sgEventId: input.sgEventId,
      sgMessageId: input.sgMessageId,
      timestamp: input.timestamp,
      eventPayloadJson: JSON.stringify(input.payload),
      source: input.source,
      createdAt,
    };
  }

  getEventById(id: string): EventRecord | null {
    const statement = this.db.prepare(`
      SELECT
        id,
        message_id as messageId,
        recipient_email as recipientEmail,
        event_type as eventType,
        sg_event_id as sgEventId,
        sg_message_id as sgMessageId,
        timestamp,
        event_payload_json as eventPayloadJson,
        source,
        created_at as createdAt
      FROM events
      WHERE id = ?
    `);

    const row = statement.get(id) as EventRecord | undefined;
    return row ?? null;
  }

  getDeliveryAttemptCount(eventId: string): number {
    const statement = this.db.prepare(`
      SELECT COUNT(*) as total
      FROM webhook_deliveries
      WHERE event_id = ?
    `);

    const row = statement.get(eventId) as { total: number };
    return row.total;
  }

  insertWebhookDelivery(input: {
    eventId: string;
    attempt: number;
    statusCode: number | null;
    success: boolean;
    responseBody: string | null;
    error: string | null;
  }): WebhookDeliveryRecord {
    const id = randomUUID();
    const attemptedAt = new Date().toISOString();

    this.db
      .prepare(
        `
        INSERT INTO webhook_deliveries (
          id, event_id, attempt, status_code, success, response_body, error, attempted_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        id,
        input.eventId,
        input.attempt,
        input.statusCode,
        input.success ? 1 : 0,
        input.responseBody,
        input.error,
        attemptedAt,
      );

    return {
      id,
      eventId: input.eventId,
      messageId: null,
      attempt: input.attempt,
      statusCode: input.statusCode,
      success: input.success,
      responseBody: input.responseBody,
      error: input.error,
      attemptedAt,
    };
  }

  getWebhookDeliveryById(id: string): WebhookDeliveryRecord | null {
    const statement = this.db.prepare(`
      SELECT
        webhook_deliveries.id,
        webhook_deliveries.event_id as eventId,
        events.message_id as messageId,
        webhook_deliveries.attempt,
        webhook_deliveries.status_code as statusCode,
        webhook_deliveries.success,
        webhook_deliveries.response_body as responseBody,
        webhook_deliveries.error,
        webhook_deliveries.attempted_at as attemptedAt
      FROM webhook_deliveries
      LEFT JOIN events ON events.id = webhook_deliveries.event_id
      WHERE webhook_deliveries.id = ?
    `);

    const row = statement.get(id) as
      | {
          id: string;
          eventId: string;
          messageId: string | null;
          attempt: number;
          statusCode: number | null;
          success: number;
          responseBody: string | null;
          error: string | null;
          attemptedAt: string;
        }
      | undefined;

    if (!row) {
      return null;
    }

    return {
      id: row.id,
      eventId: row.eventId,
      messageId: row.messageId,
      attempt: row.attempt,
      statusCode: row.statusCode,
      success: row.success === 1,
      responseBody: row.responseBody,
      error: row.error,
      attemptedAt: row.attemptedAt,
    };
  }

  listWebhookDeliveries(limit = 50): WebhookDeliveryRecord[] {
    const statement = this.db.prepare(`
      SELECT
        webhook_deliveries.id,
        webhook_deliveries.event_id as eventId,
        events.message_id as messageId,
        webhook_deliveries.attempt,
        webhook_deliveries.status_code as statusCode,
        webhook_deliveries.success,
        webhook_deliveries.response_body as responseBody,
        webhook_deliveries.error,
        webhook_deliveries.attempted_at as attemptedAt
      FROM webhook_deliveries
      LEFT JOIN events ON events.id = webhook_deliveries.event_id
      ORDER BY webhook_deliveries.attempted_at DESC
      LIMIT ?
    `);

    const rows = statement.all(limit) as Array<{
      id: string;
      eventId: string;
      messageId: string | null;
      attempt: number;
      statusCode: number | null;
      success: number;
      responseBody: string | null;
      error: string | null;
      attemptedAt: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      eventId: row.eventId,
      messageId: row.messageId,
      attempt: row.attempt,
      statusCode: row.statusCode,
      success: row.success === 1,
      responseBody: row.responseBody,
      error: row.error,
      attemptedAt: row.attemptedAt,
    }));
  }
}

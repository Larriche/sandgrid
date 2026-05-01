import express, { type NextFunction, type Request, type Response } from "express";
import { randomUUID } from "node:crypto";
import { SandgridDatabase } from "./db.ts";
import { messageEventCreateSchema, sdkMailSendSchema, webhookConfigSchema } from "./schema.ts";
import { buildEventPayload, dispatchWebhookEvent } from "./webhook.ts";

const app = express();
const port = Number(process.env.PORT ?? 3025);
const host = process.env.API_HOST ?? "127.0.0.1";
const apiKey = process.env.SANDGRID_API_KEY ?? "SG.local-dev-key";
const db = new SandgridDatabase(process.env.SANDGRID_DB_PATH);

app.use(express.json({ limit: "2mb" }));

app.use((_req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
  next();
});

app.options("*", (_req, res) => res.sendStatus(204));

function requireAuth(req: Request, res: Response, next: NextFunction) {
  const [scheme, token] = (req.header("authorization") ?? "").split(" ");
  if (scheme !== "Bearer" || token !== apiKey) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/v1/mail/send", requireAuth, (req, res) => {
  const parsed = sdkMailSendSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: "Validation failed",
      details: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const { id, requestId } = db.insertCapturedMessage(parsed.data);
  res.setHeader("x-sandgrid-message-id", id);
  res.setHeader("x-sandgrid-request-id", requestId);
  return res.status(202).send();
});

app.get("/v1/messages", requireAuth, (req, res) => {
  const limit = Number(req.query.limit ?? 50);
  const clampedLimit = Number.isNaN(limit) ? 50 : Math.min(Math.max(limit, 1), 200);
  return res.json({ messages: db.listMessages(clampedLimit) });
});

app.get("/v1/messages/:id", requireAuth, (req, res) => {
  const message = db.getMessageById(req.params.id);
  if (!message) {
    return res.status(404).json({ error: "Not found" });
  }

  if (!message.read) {
    db.markMessageRead(req.params.id);
    message.read = true;
  }

  return res.json(message);
});

app.get("/v1/messages/:id/raw", requireAuth, (req, res) => {
  const row = db.getMessageRawById(req.params.id);
  if (!row) {
    return res.status(404).json({ error: "Not found" });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(row.payloadJson);
  } catch {
    payload = row.payloadJson;
  }

  return res.json({ id: row.id, requestId: row.requestId, receivedAt: row.receivedAt, payload });
});

app.get("/v1/event-webhook/status", requireAuth, (_req, res) => {
  return res.json({
    config: db.getWebhookConfig(),
    deliveries: db.listWebhookDeliveries(25),
  });
});

app.put("/v1/event-webhook/config", requireAuth, (req, res) => {
  const parsed = webhookConfigSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: "Validation failed",
      details: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const current = db.getWebhookConfig();
  const updatedConfig = {
    targetUrl: parsed.data.targetUrl === undefined ? current.targetUrl : parsed.data.targetUrl,
    authHeader: parsed.data.authHeader === undefined ? current.authHeader : parsed.data.authHeader,
    enabled: parsed.data.enabled === undefined ? current.enabled : parsed.data.enabled,
    timeoutMs: parsed.data.timeoutMs ?? current.timeoutMs,
  };

  return res.json({ config: db.updateWebhookConfig(updatedConfig) });
});

app.delete("/v1/messages/:id", requireAuth, (req, res) => {
  const deleted = db.deleteMessageById(req.params.id);
  if (!deleted) {
    return res.status(404).json({ error: "Not found" });
  }
  return res.json({ deleted: true });
});

app.delete("/v1/messages", requireAuth, (_req, res) => {
  const count = db.deleteAllMessages();
  return res.json({ deleted: count });
});

app.post("/v1/messages/:id/events", requireAuth, async (req, res) => {
  const message = db.getMessageById(req.params.id);
  if (!message) {
    return res.status(404).json({ error: "Message not found" });
  }

  const parsed = messageEventCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(422).json({
      error: "Validation failed",
      details: parsed.error.issues.map((issue) => ({
        path: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const toRecipient = message.recipients.find((recipient) => recipient.type === "to")?.email;
  const recipient = parsed.data.recipient ?? toRecipient ?? message.recipients[0]?.email;
  if (!recipient) {
    return res.status(400).json({ error: "Cannot determine recipient for event" });
  }

  const eventId = randomUUID();
  const eventPayload = buildEventPayload({
    messageId: message.id,
    requestId: message.requestId,
    payloadJson: message.payloadJson,
    recipient,
    eventType: parsed.data.event,
    eventId,
    metadata: {
      url: parsed.data.url,
      ip: parsed.data.ip,
      useragent: parsed.data.useragent,
      reason: parsed.data.reason,
      status: parsed.data.status,
      type: parsed.data.type,
    },
  });

  const event = db.insertEvent({
    messageId: message.id,
    recipientEmail: recipient,
    eventType: parsed.data.event,
    sgEventId: eventId,
    sgMessageId: `${message.id}.${message.requestId}`,
    timestamp: eventPayload.timestamp,
    payload: eventPayload,
    source: "ui",
  });

  const delivery = await dispatchWebhookEvent(db, event.id, event.eventPayloadJson);

  return res.status(201).json({
    event: {
      id: event.id,
      messageId: event.messageId,
      recipientEmail: event.recipientEmail,
      eventType: event.eventType,
      sgEventId: event.sgEventId,
      sgMessageId: event.sgMessageId,
      timestamp: event.timestamp,
      payload: eventPayload,
    },
    delivery,
  });
});

app.post("/v1/events/:id/retry", requireAuth, async (req, res) => {
  const event = db.getEventById(req.params.id);
  if (!event) {
    return res.status(404).json({ error: "Event not found" });
  }

  const delivery = await dispatchWebhookEvent(db, event.id, event.eventPayloadJson);
  return res.json({ eventId: event.id, delivery });
});

app.listen(port, host, () => {
  const displayHost = host === "0.0.0.0" ? "localhost" : host;
  console.log(`SandGrid API listening on http://${displayHost}:${port}`);
});

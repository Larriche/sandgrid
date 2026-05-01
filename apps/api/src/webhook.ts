import type { SandgridDatabase } from "./db.ts";

export type EventWebhookPayload = {
  email: string;
  timestamp: number;
  event: string;
  sg_event_id: string;
  sg_message_id: string;
  category?: unknown;
  custom_args?: unknown;
  ip?: string;
  useragent?: string;
  url?: string;
  reason?: string;
  status?: string;
  type?: string;
};

type EventMetadata = {
  url?: string;
  ip?: string;
  useragent?: string;
  reason?: string;
  status?: string;
  type?: string;
};

function parsePayloadJson(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function buildEventPayload(input: {
  messageId: string;
  requestId: string;
  payloadJson: string;
  recipient: string;
  eventType: string;
  eventId: string;
  metadata: EventMetadata;
}): EventWebhookPayload {
  const original = parsePayloadJson(input.payloadJson);

  const payload: EventWebhookPayload = {
    email: input.recipient,
    timestamp: Math.floor(Date.now() / 1000),
    event: input.eventType,
    sg_event_id: input.eventId,
    sg_message_id: `${input.messageId}.${input.requestId}`,
  };

  if (original.categories) payload.category = original.categories;
  if (original.custom_args) payload.custom_args = original.custom_args;
  if (input.metadata.ip) payload.ip = input.metadata.ip;
  if (input.metadata.useragent) payload.useragent = input.metadata.useragent;
  if (input.metadata.url) payload.url = input.metadata.url;
  if (input.metadata.reason) payload.reason = input.metadata.reason;
  if (input.metadata.status) payload.status = input.metadata.status;
  if (input.metadata.type) payload.type = input.metadata.type;

  return payload;
}

export async function dispatchWebhookEvent(db: SandgridDatabase, eventId: string, payloadJson: string) {
  const config = db.getWebhookConfig();

  if (!config.enabled || !config.targetUrl) {
    return {
      attempted: false,
      reason: "Webhook is disabled or targetUrl is not configured",
      delivery: null,
    };
  }

  const attempt = db.getDeliveryAttemptCount(eventId) + 1;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (config.authHeader) {
      headers.authorization = config.authHeader;
    }

    const response = await fetch(config.targetUrl, {
      method: "POST",
      headers,
      body: payloadJson,
      signal: controller.signal,
    });

    const responseBody = await response.text();
    const delivery = db.insertWebhookDelivery({
      eventId,
      attempt,
      statusCode: response.status,
      success: response.ok,
      responseBody,
      error: null,
    });

    return { attempted: true, reason: null, delivery };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown webhook delivery error";
    const delivery = db.insertWebhookDelivery({
      eventId,
      attempt,
      statusCode: null,
      success: false,
      responseBody: null,
      error: message,
    });

    return { attempted: true, reason: null, delivery };
  } finally {
    clearTimeout(timer);
  }
}

import type { MessageDetail, MessageSummary, WebhookConfig, WebhookDelivery } from "./types";

export type ApiClient = ReturnType<typeof createApiClient>;

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "http://localhost:3025";

export function createApiClient(apiKey: string) {
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        ...(init?.headers ?? {}),
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`${response.status} ${response.statusText}: ${text}`);
    }

    return (await response.json()) as T;
  }

  return {
    getMessages: () =>
      request<{ messages: MessageSummary[] }>("/v1/messages"),

    getMessage: (id: string) =>
      request<MessageDetail>(`/v1/messages/${id}`),

    getWebhookStatus: () =>
      request<{ config: WebhookConfig; deliveries: WebhookDelivery[] }>("/v1/event-webhook/status"),

    saveWebhookConfig: (config: WebhookConfig) =>
      request<{ config: WebhookConfig }>("/v1/event-webhook/config", {
        method: "PUT",
        body: JSON.stringify({
          targetUrl: config.targetUrl,
          authHeader: config.authHeader,
          enabled: config.enabled,
          timeoutMs: config.timeoutMs,
        }),
      }),

    createEvent: (messageId: string, eventType: string, url?: string) =>
      request(`/v1/messages/${messageId}/events`, {
        method: "POST",
        body: JSON.stringify(url ? { event: eventType, url } : { event: eventType }),
      }),

    retryEvent: (eventId: string) =>
      request(`/v1/events/${eventId}/retry`, { method: "POST" }),
  };
}

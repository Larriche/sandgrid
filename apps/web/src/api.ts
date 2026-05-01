import type { MessageDetail, MessageSummary, WebhookConfig, WebhookDelivery } from "./types";

export type ApiClient = ReturnType<typeof createApiClient>;

const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "http://localhost:3025";

type ApiErrorDetail = {
  path?: string;
  message?: string;
};

type ApiErrorPayload = {
  error?: string;
  details?: ApiErrorDetail[];
};

export class ApiRequestError extends Error {
  status: number;
  statusText: string;

  constructor(status: number, statusText: string, message: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.statusText = statusText;
  }
}

function getApiErrorPayload(value: unknown): ApiErrorPayload | null {
  if (typeof value !== "object" || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const details = Array.isArray(record.details)
    ? record.details
        .filter((detail): detail is Record<string, unknown> => typeof detail === "object" && detail !== null)
        .map((detail) => ({
          path: typeof detail.path === "string" ? detail.path : undefined,
          message: typeof detail.message === "string" ? detail.message : undefined,
        }))
    : undefined;

  return {
    error: typeof record.error === "string" ? record.error : undefined,
    details,
  };
}

function friendlyValidationMessage(detail: ApiErrorDetail): string {
  if (detail.path === "targetUrl") {
    if (detail.message?.includes("required when webhook dispatching is enabled")) {
      return "Set a webhook URL before enabling webhook dispatching.";
    }
    return "Enter a valid webhook URL, including http:// or https://.";
  }
  if (detail.path === "authHeader") {
    return "Enter an auth header value or leave it blank.";
  }
  if (detail.path === "timeoutMs") {
    return "Timeout must be between 100 and 30000 ms.";
  }
  if (detail.path === "enabled") {
    return "The webhook enabled setting was invalid. Refresh and try again.";
  }
  return detail.message ?? "Check the highlighted settings and try again.";
}

function buildErrorMessage(status: number, statusText: string, payload: unknown, responseText: string): string {
  if (status === 401) {
    return "Your API key was rejected. Check the API connection settings.";
  }

  const apiError = getApiErrorPayload(payload);
  if (apiError) {
    if (apiError.error === "Validation failed" && apiError.details?.length) {
      return apiError.details.map(friendlyValidationMessage).join(" ");
    }
    if (apiError.error) {
      return apiError.error;
    }
  }

  if (responseText.trim().length > 0) {
    return responseText;
  }

  return `Request failed with ${status} ${statusText}`;
}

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

    const responseText = await response.text();
    let payload: unknown = null;
    if (responseText.trim().length > 0) {
      try {
        payload = JSON.parse(responseText);
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      throw new ApiRequestError(
        response.status,
        response.statusText,
        buildErrorMessage(response.status, response.statusText, payload, responseText),
      );
    }

    return payload as T;
  }

  return {
    getMessages: () =>
      request<{ messages: MessageSummary[] }>("/v1/messages"),

    getMessage: (id: string) =>
      request<MessageDetail>(`/v1/messages/${id}`),

    getWebhookStatus: () =>
      request<{ config: WebhookConfig; deliveries: WebhookDelivery[] }>("/v1/event-webhook/status"),

    saveWebhookConfig: (config: WebhookConfig) => {
      const body: {
        targetUrl: string | null;
        authHeader?: string;
        enabled: boolean;
        timeoutMs: number;
      } = {
        targetUrl: config.targetUrl,
        enabled: config.enabled,
        timeoutMs: config.timeoutMs,
      };

      if (config.authHeader && config.authHeader.trim().length > 0) {
        body.authHeader = config.authHeader;
      }

      return request<{ config: WebhookConfig }>("/v1/event-webhook/config", {
        method: "PUT",
        body: JSON.stringify(body),
      });
    },

    createEvent: (messageId: string, eventType: string, url?: string) =>
      request(`/v1/messages/${messageId}/events`, {
        method: "POST",
        body: JSON.stringify(url ? { event: eventType, url } : { event: eventType }),
      }),

    retryEvent: (eventId: string) =>
      request(`/v1/events/${eventId}/retry`, { method: "POST" }),

    deleteMessage: (id: string) =>
      request<{ deleted: boolean }>(`/v1/messages/${id}`, { method: "DELETE" }),

    clearAllMessages: () =>
      request<{ deleted: number }>("/v1/messages", { method: "DELETE" }),
  };
}

export type ViewMode = "inbox" | "activity" | "settings";

export type MessageSummary = {
  id: string;
  fromEmail: string;
  subject: string | null;
  read: boolean;
  status: string;
  receivedAt: string;
};

export type MessageRecipient = {
  email: string;
  type: "to" | "cc" | "bcc";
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
  recipients: MessageRecipient[];
};

export type WebhookConfig = {
  targetUrl: string | null;
  authHeader: string | null;
  enabled: boolean;
  timeoutMs: number;
  updatedAt: string;
};

export type WebhookDelivery = {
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

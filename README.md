# SandGrid

SandGrid is a local email sink for development, in the same spirit as [Mailhog](https://github.com/mailhog/MailHog) but designed for applications that talk to SendGrid rather than an SMTP server. If you have a fake email provider implementation that intercepts outgoing mail during local development and forwards it somewhere, SandGrid is the somewhere — it captures the messages and displays them in a web UI instead of delivering them.

The send payload accepted by SandGrid's `/v1/mail/send` endpoint mirrors the [@sendgrid/mail](https://github.com/sendgrid/sendgrid-nodejs/tree/main/packages/mail) SDK payload. Webhook event payloads emitted by SandGrid also follow the SendGrid Event Webhook format, so your event handlers work against local data without any adaptation. You can trigger open, click, bounce, and other events from the UI or the API to exercise your webhook handlers end-to-end.

## Usage

The typical integration is a fake email provider class that you swap in for your real SendGrid client in local/test environments. It sends to SandGrid's `/v1/mail/send` endpoint, which accepts the same payload shape as the `@sendgrid/mail` SDK.

```typescript
type Attachment = {
  filename: string;
  content: string;       // base64-encoded
  type?: string;
  disposition?: "attachment" | "inline";
  contentId?: string;
};

type SendEmailPayload = {
  from: string;
  to: string | string[];
  cc?: string | string[];
  bcc?: string | string[];
  replyTo?: string;
  subject?: string;
  text?: string;
  html?: string;
  attachments?: Attachment[];
};

export class FakeEmailSDK {
  private readonly baseUrl: string;
  private apiKey = "";

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  setApiKey(apiKey: string): void {
    this.apiKey = apiKey;
  }

  async send(payload: SendEmailPayload): Promise<void> {
    const response = await fetch(`${this.baseUrl}/v1/mail/send`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`SandGrid rejected the message: ${response.status} ${response.statusText}`);
    }
  }
}
```

Wire it up alongside your real client:

```typescript
const emailClient =
  process.env.NODE_ENV === "production"
    ? new RealSendGridSDK()
    : new FakeEmailSDK("http://localhost:3025");

emailClient.setApiKey(process.env.SENDGRID_API_KEY ?? "SG.local-dev-key");
```

## Running with Docker

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| Web UI  | http://localhost:5173 |
| API     | http://localhost:3025 |

The SQLite database is persisted in a Docker volume so captured messages survive container restarts.

By default, Docker publishes both ports only on the loopback interface (`127.0.0.1`) so SandGrid is not reachable from other machines on your network.

## Sending an email

**Endpoint:** `POST /v1/mail/send`  
**Auth:** `Authorization: Bearer <api-key>` (default: `SG.local-dev-key`)

```json
{
  "from": "sender@example.com",
  "to": "recipient@example.com",
  "subject": "Hello",
  "text": "Plain text body",
  "html": "<p>HTML body</p>"
}
```

At least one of `text` or `html` is required. All other fields are optional.

### Full payload reference

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `from` | string (email) | yes | Sender address |
| `to` | string \| string[] | yes | One or more recipient addresses |
| `cc` | string \| string[] | no | CC recipients |
| `bcc` | string \| string[] | no | BCC recipients |
| `replyTo` | string (email) | no | Reply-to address |
| `subject` | string | no | Email subject line |
| `text` | string | no* | Plain text body |
| `html` | string | no* | HTML body |
| `attachments` | Attachment[] | no | File attachments (see below) |

*At least one of `text` or `html` must be provided.

### Attachment object

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `filename` | string | yes | File name |
| `content` | string | yes | Base64-encoded file content |
| `type` | string | no | MIME type (e.g. `application/pdf`) |
| `disposition` | `"attachment"` \| `"inline"` | no | Defaults to attachment |
| `contentId` | string | no | Content-ID for inline images |

### Example with curl

```bash
curl -X POST http://localhost:3025/v1/mail/send \
  -H "Authorization: Bearer SG.local-dev-key" \
  -H "Content-Type: application/json" \
  -d '{
    "from": "sender@example.com",
    "to": ["alice@example.com", "bob@example.com"],
    "subject": "Test email",
    "text": "Hello from SandGrid",
    "html": "<h1>Hello from SandGrid</h1>"
  }'
```

A `202 Accepted` response means the message was captured. The response headers include `x-sandgrid-message-id` and `x-sandgrid-request-id`.

## Event webhook payload

When an email event is triggered (via the UI or the API), SandGrid POSTs a JSON payload to your configured webhook URL. Your endpoint must accept `POST` requests with `Content-Type: application/json`.

### Payload fields

| Field | Type | Description |
|-------|------|-------------|
| `email` | string | Recipient address the event applies to |
| `timestamp` | number | Unix timestamp (seconds) of when the event occurred |
| `event` | string | Event type (see below) |
| `sg_event_id` | string | Unique ID for this event |
| `sg_message_id` | string | Identifies the original message (`<message-id>.<request-id>`) |
| `category` | any | Copied from the original `categories` field of the sent email, if present |
| `custom_args` | any | Copied from the original `custom_args` field of the sent email, if present |
| `url` | string | Clicked URL — present on `click` events |
| `ip` | string | IP address of the recipient — present when provided |
| `useragent` | string | User agent string — present when provided |
| `reason` | string | Reason for failure — present on `bounce` / `dropped` / `deferred` events |
| `status` | string | SMTP status code — present on `bounce` events |
| `type` | string | Bounce type (e.g. `bounce`, `blocked`) — present on `bounce` events |

### Event types

| Event | Description |
|-------|-------------|
| `open` | Recipient opened the email |
| `click` | Recipient clicked a link (`url` field will be set) |
| `bounce` | Email was rejected by the receiving server |
| `dropped` | Email was dropped before delivery was attempted |
| `deferred` | Delivery was delayed and will be retried |
| `spamreport` | Recipient marked the email as spam |
| `unsubscribe` | Recipient clicked the global unsubscribe link |
| `group_unsubscribe` | Recipient unsubscribed from a specific group |
| `group_resubscribe` | Recipient resubscribed to a specific group |

### Example payloads

**open**
```json
{
  "email": "recipient@example.com",
  "timestamp": 1746092400,
  "event": "open",
  "sg_event_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sg_message_id": "msg-id.req-id",
  "ip": "203.0.113.42",
  "useragent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"
}
```

**click**
```json
{
  "email": "recipient@example.com",
  "timestamp": 1746092400,
  "event": "click",
  "sg_event_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sg_message_id": "msg-id.req-id",
  "url": "https://example.com/confirm",
  "ip": "203.0.113.42",
  "useragent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"
}
```

**bounce**
```json
{
  "email": "recipient@example.com",
  "timestamp": 1746092400,
  "event": "bounce",
  "sg_event_id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
  "sg_message_id": "msg-id.req-id",
  "reason": "550 5.1.1 The email account does not exist",
  "status": "5.1.1",
  "type": "bounce"
}
```

## Configuration

Environment variables for the API container:

| Variable | Default | Description |
|----------|---------|-------------|
| `API_HOST` | `127.0.0.1` | Interface the API binds to when running directly (outside Docker). |
| `PORT` | `3025` | Port the API listens on |
| `SANDGRID_API_KEY` | `SG.local-dev-key` | Bearer token required for all requests |
| `SANDGRID_DB_PATH` | `/data/sandgrid.db` | Path to the SQLite database file |

In Docker, `API_HOST` is set to `0.0.0.0` inside the container, while port publishing remains localhost-only via `127.0.0.1:<host-port>:<container-port>` mappings.

Override these in `docker-compose.yml` or via a `.env` file alongside it.

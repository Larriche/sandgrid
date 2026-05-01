# SandGrid

A local email testing tool with a SendGrid-compatible API. Point your application's SendGrid client at SandGrid during development and all outgoing emails are captured and displayed in the web UI instead of being delivered. You can also simulate email events (opens, clicks, bounces, etc.) and test webhook integrations without sending real mail.

## Running with Docker

```bash
docker compose up --build
```

| Service | URL |
|---------|-----|
| Web UI  | http://localhost:5173 |
| API     | http://localhost:3025 |

The SQLite database is persisted in a Docker volume so captured messages survive container restarts.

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
| `PORT` | `3025` | Port the API listens on |
| `SANDGRID_API_KEY` | `SG.local-dev-key` | Bearer token required for all requests |
| `SANDGRID_DB_PATH` | `/data/sandgrid.db` | Path to the SQLite database file |

Override these in `docker-compose.yml` or via a `.env` file alongside it.

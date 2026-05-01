import { type FormEvent, type SyntheticEvent, useEffect, useMemo, useState } from "react";
import { eventOptions } from "../constants";
import type { MessageDetail as MessageDetailType } from "../types";

type DetailTab = "message" | "attachments" | "raw" | "webhook";

type Attachment = {
  filename?: string;
  content?: string;
  type?: string;
  disposition?: string;
  contentId?: string;
};

type MessageDetailProps = {
  busy: boolean;
  selectedId: string | null;
  selectedDetail: MessageDetailType | null;
  onCreateEvent: (eventType: string, url?: string) => void;
};

export function MessageDetail({ busy, selectedId, selectedDetail, onCreateEvent }: MessageDetailProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>("message");
  const [htmlFrameHeight, setHtmlFrameHeight] = useState(560);
  const [eventType, setEventType] = useState<(typeof eventOptions)[number]>("open");
  const [eventUrl, setEventUrl] = useState("");

  useEffect(() => {
    setActiveTab("message");
  }, [selectedId]);

  const attachments = useMemo((): Attachment[] => {
    if (!selectedDetail) return [];
    try {
      const parsed = JSON.parse(selectedDetail.payloadJson) as { attachments?: Attachment[] };
      return Array.isArray(parsed.attachments) ? parsed.attachments : [];
    } catch {
      return [];
    }
  }, [selectedDetail]);

  const rawPayload = useMemo(() => {
    if (!selectedDetail) return "";
    try {
      return JSON.stringify(JSON.parse(selectedDetail.payloadJson), null, 2);
    } catch {
      return selectedDetail.payloadJson;
    }
  }, [selectedDetail]);

  const htmlPreviewSrcDoc = useMemo(() => {
    if (!selectedDetail?.htmlBody) return "";
    return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <base target="_blank" />
    <style>
      html, body { margin: 0; padding: 0; background: #ffffff; color: #111111; }
      img, video { max-width: 100%; height: auto; }
      table { max-width: 100% !important; }
      body { overflow-wrap: anywhere; }
    </style>
  </head>
  <body>${selectedDetail.htmlBody}</body>
</html>`;
  }, [selectedDetail]);

  function onHtmlPreviewLoad(event: SyntheticEvent<HTMLIFrameElement>) {
    const doc = event.currentTarget.contentDocument;
    if (!doc) return;
    const nextHeight = Math.max(doc.body?.scrollHeight ?? 0, doc.documentElement?.scrollHeight ?? 0, 320);
    setHtmlFrameHeight(Math.min(nextHeight + 8, 1800));
  }

  function onSubmitEvent(e: FormEvent) {
    e.preventDefault();
    onCreateEvent(eventType, eventType === "click" ? eventUrl : undefined);
  }

  if (!selectedDetail) {
    return (
      <div className="card detail-card">
        <p>Select a message from the list to inspect details.</p>
      </div>
    );
  }

  return (
    <div className="card detail-card">
      <div className="detail-tabs" role="tablist" aria-label="Message detail tabs">
        {(["message", "attachments", "webhook", "raw"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            className={activeTab === tab ? "tab-button active" : "tab-button"}
            onClick={() => setActiveTab(tab)}
          >
            {tab === "message" && "Message"}
            {tab === "attachments" && `Attachments (${attachments.length})`}
            {tab === "webhook" && "Trigger Webhook"}
            {tab === "raw" && "Raw Payload"}
          </button>
        ))}
      </div>

      {activeTab === "message" && (
        <div className="tab-panel">
          <details className="collapsible">
            <summary>Sender Info</summary>
            <dl className="detail-fields">
              <div className="detail-field">
                <dt>From</dt>
                <dd>{selectedDetail.fromEmail}</dd>
              </div>
              <div className="detail-field">
                <dt>Subject</dt>
                <dd>{selectedDetail.subject ?? "(none)"}</dd>
              </div>
              <div className="detail-field">
                <dt>Reply-To</dt>
                <dd>{selectedDetail.replyTo ?? "(none)"}</dd>
              </div>
            </dl>
          </details>

          <details className="collapsible">
            <summary>Recipient Info</summary>
            <dl className="detail-fields">
              <div className="detail-field">
                <dt>Recipients</dt>
                <dd>
                  <div className="recipient-chips">
                    {selectedDetail.recipients.map((recipient) => (
                      <span key={`${recipient.type}-${recipient.email}`} className="recipient-chip">
                        {recipient.type}:{recipient.email}
                      </span>
                    ))}
                  </div>
                </dd>
              </div>
            </dl>
          </details>

          {selectedDetail.htmlBody ? (
            <div className="content-block">
              <h3>Rendered HTML</h3>
              <div className="html-preview-shell">
                <iframe
                  title="Rendered email HTML preview"
                  className="html-preview-frame"
                  srcDoc={htmlPreviewSrcDoc}
                  sandbox="allow-same-origin allow-popups"
                  onLoad={onHtmlPreviewLoad}
                  style={{ height: `${htmlFrameHeight}px` }}
                  loading="lazy"
                />
              </div>
            </div>
          ) : null}

          {selectedDetail.textBody ? (
            <div className="content-block">
              <h3>Text Content</h3>
              <pre>{selectedDetail.textBody}</pre>
            </div>
          ) : null}
        </div>
      )}

      {activeTab === "attachments" && (
        <div className="tab-panel">
          {attachments.length === 0 ? (
            <p className="muted">No attachments for this message.</p>
          ) : (
            <ul className="attachment-list">
              {attachments.map((attachment, index) => (
                <li key={`${attachment.filename ?? "attachment"}-${index}`} className="attachment-card">
                  <h4>{attachment.filename ?? `Attachment ${index + 1}`}</h4>
                  <p><span>Type</span>{attachment.type ?? "(unspecified)"}</p>
                  <p><span>Disposition</span>{attachment.disposition ?? "(unspecified)"}</p>
                  <p>
                    <span>Size</span>
                    {attachment.content ? `${attachment.content.length} chars (base64)` : "(no content)"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {activeTab === "webhook" && (
        <div className="tab-panel">
          <h3>Trigger Webhook Event</h3>
          <p className="muted">Events are always tied to this selected message.</p>
          <form className="form-grid" onSubmit={onSubmitEvent}>
            <label>
              Event Type
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as (typeof eventOptions)[number])}
              >
                {eventOptions.map((event) => (
                  <option key={event} value={event}>{event}</option>
                ))}
              </select>
            </label>
            <label>
              Click URL
              <input
                placeholder="Required when event type is click"
                value={eventUrl}
                onChange={(e) => setEventUrl(e.target.value)}
              />
            </label>
            <button type="submit" disabled={busy || !selectedId}>
              Trigger Event For Message
            </button>
          </form>
        </div>
      )}

      {activeTab === "raw" && (
        <div className="tab-panel">
          <h3>Raw Payload JSON</h3>
          <pre className="raw-payload-pre">{rawPayload}</pre>
        </div>
      )}
    </div>
  );
}

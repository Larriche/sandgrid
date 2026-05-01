import { useMemo, useState } from "react";
import type { MessageDetail, WebhookDelivery } from "../types";

type ActivityViewProps = {
  busy: boolean;
  deliveries: WebhookDelivery[];
  onRetry: (eventId: string) => void;
  selectedDetail: MessageDetail | null;
};

export function ActivityView(props: ActivityViewProps) {
  const { busy, deliveries, onRetry } = props;
  const [messageIdFilter, setMessageIdFilter] = useState("");
  const [copiedToken, setCopiedToken] = useState("");

  const filteredDeliveries = useMemo(() => {
    const searchTerm = messageIdFilter.trim().toLowerCase();
    if (!searchTerm) {
      return deliveries;
    }

    return deliveries.filter((delivery) => {
      const messageId = delivery.messageId ?? "";
      return messageId.toLowerCase().includes(searchTerm);
    });
  }, [deliveries, messageIdFilter]);

  async function onCopy(value: string) {
    if (!value) {
      return;
    }

    try {
      await navigator.clipboard.writeText(value);
      setCopiedToken(value);
      window.setTimeout(() => setCopiedToken(""), 1400);
    } catch {
      setCopiedToken("");
    }
  }

  if (deliveries.length === 0) {
    return (
      <section className="view-single inbox-empty-shell">
        <div className="card inbox-empty-card">
          <div className="inbox-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28">
              <path
                d="M22 12h-4l-3 9L9 3l-3 9H2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h3>No activity yet</h3>
          <p className="muted">Webhook delivery attempts will appear here.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="view-single">
      <div className="card activity-card">
        <div className="activity-filter-row activity-filter-row-inline">
          <label>
            <input
              aria-label="Filter by message ID"
              value={messageIdFilter}
              onChange={(e) => setMessageIdFilter(e.target.value)}
              placeholder="Search by message ID"
            />
          </label>
        </div>

        <ul className="delivery-list delivery-grid">
          {filteredDeliveries.length === 0 && (
            <li className="delivery-card delivery-card-empty">No webhook deliveries match this filter.</li>
          )}

          {filteredDeliveries.map((delivery) => (
            <li key={delivery.id} className="delivery-card">
              <div className="delivery-meta">
                <strong className={delivery.success ? "delivery-ok" : "delivery-fail"}>
                  {delivery.success ? "Delivered" : "Failed"}
                </strong>
                <span>{new Date(delivery.attemptedAt).toLocaleString()}</span>
              </div>

              <div className="delivery-id-stack">
                <div className="delivery-id-row">
                  <span>message</span>
                  <div className="id-copy-row">
                    <code>{delivery.messageId ?? "unknown"}</code>
                    {delivery.messageId ? (
                      <button
                        type="button"
                        className="copy-id-button"
                        onClick={() => void onCopy(delivery.messageId as string)}
                        aria-label="Copy message ID"
                        title={copiedToken === delivery.messageId ? "Copied" : "Copy message ID"}
                      >
                        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                          <rect x="9" y="9" width="10" height="10" rx="2" ry="2" fill="none" stroke="currentColor" strokeWidth="2" />
                          <rect x="5" y="5" width="10" height="10" rx="2" ry="2" fill="none" stroke="currentColor" strokeWidth="2" />
                        </svg>
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="delivery-id-row">
                  <span>event</span>
                  <div className="id-copy-row">
                    <code>{delivery.eventId}</code>
                    <button
                      type="button"
                      className="copy-id-button"
                      onClick={() => void onCopy(delivery.eventId)}
                      aria-label="Copy event ID"
                      title={copiedToken === delivery.eventId ? "Copied" : "Copy event ID"}
                    >
                      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
                        <rect x="9" y="9" width="10" height="10" rx="2" ry="2" fill="none" stroke="currentColor" strokeWidth="2" />
                        <rect x="5" y="5" width="10" height="10" rx="2" ry="2" fill="none" stroke="currentColor" strokeWidth="2" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>

              <div className="delivery-stats-row">
                <p className="delivery-line">
                  <span>attempt</span>
                  <strong>#{delivery.attempt}</strong>
                </p>
                <p className="delivery-line">
                  <span>status</span>
                  <strong>{delivery.statusCode ?? "error"}</strong>
                </p>
              </div>

              {!delivery.success && (
                <button
                  className="retry-event-button"
                  onClick={() => onRetry(delivery.eventId)}
                  disabled={busy}
                >
                  Retry Event
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

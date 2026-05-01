import type { MessageSummary } from "../types";

function formatMessageDate(receivedAt: string): string {
  const now = new Date();
  const date = new Date(receivedAt);
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins} min ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return "yesterday";

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

type MessageListProps = {
  messages: MessageSummary[];
  selectedId: string | null;
  onSelectMessage: (id: string) => void;
  onClearAllMessages: () => void;
  busy: boolean;
};

export function MessageList({ messages, selectedId, onSelectMessage, onClearAllMessages, busy }: MessageListProps) {
  return (
    <div className="card messages-card">
      <div className="card-title-row messages-list-header">
        <span className="muted" style={{ fontSize: "0.82rem" }}>
          {messages.length} message{messages.length !== 1 ? "s" : ""}
        </span>
        <button
          type="button"
          className="clear-all-button"
          onClick={onClearAllMessages}
          disabled={busy}
          title="Delete all messages"
        >
          Clear all
        </button>
      </div>
      <ul className="message-list">
        {messages.map((message) => (
          <li key={message.id}>
            <button
              className={
                selectedId === message.id
                  ? "message-item active"
                  : message.read
                    ? "message-item"
                    : "message-item unread"
              }
              onClick={() => onSelectMessage(message.id)}
            >
              <strong className="message-subject-row">
                {!message.read ? <span className="message-unread-dot" aria-hidden="true" /> : null}
                <span>{message.subject ?? "(no subject)"}</span>
              </strong>
              <span>{message.fromEmail}</span>
              <small>{formatMessageDate(message.receivedAt)}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

import type { MessageSummary } from "../types";

type MessageListProps = {
  messages: MessageSummary[];
  selectedId: string | null;
  onSelectMessage: (id: string) => void;
};

export function MessageList({ messages, selectedId, onSelectMessage }: MessageListProps) {
  return (
    <div className="card messages-card">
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
              <small>{new Date(message.receivedAt).toLocaleString()}</small>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

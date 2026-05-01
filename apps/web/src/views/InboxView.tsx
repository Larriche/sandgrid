import { MessageDetail } from "../components/MessageDetail";
import { MessageList } from "../components/MessageList";
import type { MessageDetail as MessageDetailType, MessageSummary } from "../types";

type InboxViewProps = {
  busy: boolean;
  messages: MessageSummary[];
  selectedId: string | null;
  selectedDetail: MessageDetailType | null;
  onCreateEvent: (eventType: string, url?: string) => void;
  onSelectMessage: (id: string) => void;
  onDeleteMessage: (id: string) => void;
  onClearAllMessages: () => void;
};

export function InboxView({ busy, messages, selectedId, selectedDetail, onCreateEvent, onSelectMessage, onDeleteMessage, onClearAllMessages }: InboxViewProps) {
  if (messages.length === 0) {
    return (
      <section className="view-single inbox-empty-shell">
        <div className="card inbox-empty-card">
          <div className="inbox-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="28" height="28">
              <path
                d="M4 5h16v14H4zM4 8h16M9 3h6"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <h3>No messages yet</h3>
          <p className="muted">Captured messages will appear here.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="view-shell">
      <MessageList
        messages={messages}
        selectedId={selectedId}
        onSelectMessage={onSelectMessage}
        onClearAllMessages={onClearAllMessages}
        busy={busy}
      />
      <MessageDetail
        busy={busy}
        selectedId={selectedId}
        selectedDetail={selectedDetail}
        onCreateEvent={onCreateEvent}
        onDeleteMessage={onDeleteMessage}
      />
    </section>
  );
}

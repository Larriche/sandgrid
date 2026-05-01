import type { ViewMode } from "../types";

type MainHeaderProps = {
  viewMode: ViewMode;
  subtitle: string;
  busy: boolean;
  onRefreshMessages: () => void;
};

export function MainHeader({ viewMode, subtitle, busy, onRefreshMessages }: MainHeaderProps) {
  const title =
    viewMode === "inbox"
      ? "Message Workspace"
      : viewMode === "settings"
        ? "Settings"
        : "Event Activity";

  return (
    <header className="main-header">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <button
        type="button"
        className={busy ? "refresh-icon-button busy" : "refresh-icon-button"}
        onClick={onRefreshMessages}
        disabled={busy}
        aria-label="Refresh messages"
        title="Refresh messages"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path
            d="M20 12a8 8 0 1 1-2.34-5.66M20 4v6h-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </header>
  );
}

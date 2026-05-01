import type { ViewMode } from "../types";

type SidebarProps = {
  viewMode: ViewMode;
  setViewMode: (mode: ViewMode) => void;
  unreadCount: number;
};

export function Sidebar(props: SidebarProps) {
  const { viewMode, setViewMode, unreadCount } = props;

  return (
    <aside className="sidebar">
      <div className="brand-block">
        <h1 className="brand-title">
          <span className="brand-sand">Sand</span>
          <span className="brand-grid">Grid</span>
        </h1>
        <p>Local SendGrid-style sandbox</p>
      </div>

      <nav className="menu-block">
        <button
          className={viewMode === "inbox" ? "menu-item active" : "menu-item"}
          onClick={() => setViewMode("inbox")}
        >
          <span>Inbox</span>
          {unreadCount > 0 ? <span className="menu-badge">{unreadCount}</span> : null}
        </button>
        <button
          className={viewMode === "activity" ? "menu-item active" : "menu-item"}
          onClick={() => setViewMode("activity")}
        >
          Activity
        </button>
        <button
          className={viewMode === "settings" ? "menu-item active" : "menu-item"}
          onClick={() => setViewMode("settings")}
        >
          Settings
        </button>
      </nav>
    </aside>
  );
}

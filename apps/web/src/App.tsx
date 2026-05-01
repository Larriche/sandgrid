import { useEffect, useMemo, useRef, useState } from "react";
import { createApiClient } from "./api";
import { ActivityView } from "./views/ActivityView";
import { InboxView } from "./views/InboxView";
import { SettingsView } from "./views/SettingsView";
import { MainHeader } from "./components/MainHeader";
import { Sidebar } from "./components/Sidebar";
import type { MessageDetail, MessageSummary, ViewMode, WebhookConfig, WebhookDelivery } from "./types";

const DEFAULT_API_KEY = "SG.local-dev-key";

type ToastState = {
  id: number;
  variant: "success" | "error";
  title: string;
  message: string;
};

function readStorage(key: string, fallback: string): string {
  return localStorage.getItem(key) ?? fallback;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function App() {
  const [apiKey, setApiKey] = useState(() => readStorage("sandgrid.apiKey", DEFAULT_API_KEY));
  const [viewMode, setViewMode] = useState<ViewMode>("inbox");
  const [messages, setMessages] = useState<MessageSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<MessageDetail | null>(null);
  const [webhookConfig, setWebhookConfig] = useState<WebhookConfig | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof window.setTimeout> | null>(null);

  const api = useMemo(() => createApiClient(apiKey), [apiKey]);

  useEffect(() => { localStorage.setItem("sandgrid.apiKey", apiKey); }, [apiKey]);

  function showToast(variant: ToastState["variant"], title: string, message: string) {
    const nextToast = { id: Date.now(), variant, title, message };
    setToast(nextToast);

    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }

    toastTimeoutRef.current = window.setTimeout(
      () => setToast((current) => (current?.id === nextToast.id ? null : current)),
      variant === "error" ? 7000 : 3500,
    );
  }

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current !== null) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    };
  }, []);

  async function loadMessages() {
    setBusy(true);
    try {
      const data = await api.getMessages();
      setMessages(data.messages);

      if (data.messages.length === 0) {
        setSelectedId(null);
        setSelectedDetail(null);
        return;
      }

      const resolvedMessageId =
        selectedId && data.messages.some((message) => message.id === selectedId)
          ? selectedId
          : data.messages[0].id;

      setSelectedId(resolvedMessageId);

      const detail = await api.getMessage(resolvedMessageId);
      setSelectedDetail(detail);
      setMessages((prev) => prev.map((message) => (message.id === resolvedMessageId ? { ...message, read: true } : message)));
    } catch (error) {
      showToast("error", "Could not load messages", getErrorMessage(error, "Failed to load messages"));
    } finally {
      setBusy(false);
    }
  }

  async function loadMessageDetail(messageId: string) {
    setBusy(true);
    try {
      const detail = await api.getMessage(messageId);
      setSelectedDetail(detail);
      setMessages((prev) => prev.map((message) => (message.id === messageId ? { ...message, read: true } : message)));
    } catch (error) {
      showToast("error", "Could not load message", getErrorMessage(error, "Failed to load message detail"));
    } finally {
      setBusy(false);
    }
  }

  async function loadWebhookStatus() {
    setBusy(true);
    try {
      const data = await api.getWebhookStatus();
      setWebhookConfig(data.config);
      setDeliveries(data.deliveries);
    } catch (error) {
      showToast("error", "Could not load webhook status", getErrorMessage(error, "Failed to load webhook status"));
    } finally {
      setBusy(false);
    }
  }

  async function onSelectMessage(messageId: string) {
    setSelectedId(messageId);
    await loadMessageDetail(messageId);
  }

  async function onCreateEvent(eventType: string, url?: string) {
    if (!selectedId) return;
    setBusy(true);
    try {
      await api.createEvent(selectedId, eventType, url);
      await loadWebhookStatus();
    } catch (error) {
      showToast("error", "Could not create event", getErrorMessage(error, "Failed to create event"));
    } finally {
      setBusy(false);
    }
  }

  async function onSaveWebhookConfig(nextConfig: WebhookConfig) {
    setBusy(true);
    try {
      const result = await api.saveWebhookConfig(nextConfig);
      setWebhookConfig(result.config);
      await loadWebhookStatus();
      showToast("success", "Webhook settings saved", "Your webhook configuration was updated.");
    } catch (error) {
      showToast("error", "Could not save webhook settings", getErrorMessage(error, "Failed to save webhook config"));
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteMessage(messageId: string) {
    if (!window.confirm("Delete this message? This cannot be undone.")) return;
    setBusy(true);
    try {
      await api.deleteMessage(messageId);
      const nextMessages = messages.filter((m) => m.id !== messageId);
      setMessages(nextMessages);
      showToast("success", "Message deleted", "The message has been removed.");
      if (selectedId === messageId) {
        const nextSelected = nextMessages[0] ?? null;
        setSelectedId(nextSelected?.id ?? null);
        if (nextSelected) {
          const detail = await api.getMessage(nextSelected.id);
          setSelectedDetail(detail);
          setMessages((prev) => prev.map((m) => (m.id === nextSelected.id ? { ...m, read: true } : m)));
        } else {
          setSelectedDetail(null);
        }
      }
    } catch (error) {
      showToast("error", "Could not delete message", getErrorMessage(error, "Failed to delete message"));
    } finally {
      setBusy(false);
    }
  }

  async function onClearAllMessages() {
    if (!window.confirm("Delete all messages? This cannot be undone.")) return;
    setBusy(true);
    try {
      await api.clearAllMessages();
      setMessages([]);
      setSelectedId(null);
      setSelectedDetail(null);
      showToast("success", "Inbox cleared", "All messages have been deleted.");
    } catch (error) {
      showToast("error", "Could not clear inbox", getErrorMessage(error, "Failed to clear all messages"));
    } finally {
      setBusy(false);
    }
  }

  async function onRetry(eventId: string) {
    setBusy(true);
    try {
      await api.retryEvent(eventId);
      await loadWebhookStatus();
    } catch (error) {
      showToast("error", "Could not retry event", getErrorMessage(error, "Failed to retry event"));
    } finally {
      setBusy(false);
    }
  }

  function onSaveApiKey(value: string) {
    setApiKey(value);
    showToast("success", "API key saved", "Future requests will use the updated key.");
  }

  useEffect(() => { void loadMessages(); }, []);

  const loadMessagesRef = useRef(loadMessages);
  useEffect(() => { loadMessagesRef.current = loadMessages; });

  useEffect(() => {
    let intervalId: ReturnType<typeof setInterval> | null = null;

    function startPolling() {
      if (intervalId !== null) return;
      intervalId = setInterval(() => { void loadMessagesRef.current(); }, 10_000);
    }

    function stopPolling() {
      if (intervalId !== null) {
        clearInterval(intervalId);
        intervalId = null;
      }
    }

    function handleVisibilityChange() {
      if (document.hidden) stopPolling(); else startPolling();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    if (!document.hidden) startPolling();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      stopPolling();
    };
  }, []);

  useEffect(() => {
    if ((viewMode === "settings" || viewMode === "activity") && !webhookConfig) {
      void loadWebhookStatus();
    }
  }, [viewMode, webhookConfig]);

  const headerSubtitle = useMemo(() => {
    if (viewMode === "inbox") {
      const count = messages.length;
      return count === 0 ? "No captured messages yet" : `${count} captured message${count === 1 ? "" : "s"}`;
    }
    if (viewMode === "activity") {
      const count = deliveries.length;
      return `${count} webhook delivery attempt${count === 1 ? "" : "s"}`;
    }
    return `Webhook ${webhookConfig?.enabled ? "enabled" : "disabled"}`;
  }, [deliveries.length, messages.length, viewMode, webhookConfig?.enabled]);

  const unreadCount = useMemo(
    () => messages.filter((message) => !message.read).length,
    [messages],
  );

  return (
    <main className="app-shell">
      <Sidebar viewMode={viewMode} setViewMode={setViewMode} unreadCount={unreadCount} />

      <section className="main-panel">
        <MainHeader
          viewMode={viewMode}
          subtitle={headerSubtitle}
          busy={busy}
          onRefreshMessages={
            viewMode === "inbox" ? () => void loadMessages() : () => void loadWebhookStatus()
          }
        />

        {viewMode === "inbox" && (
          <InboxView
            busy={busy}
            messages={messages}
            selectedId={selectedId}
            selectedDetail={selectedDetail}
            onCreateEvent={(type, url) => void onCreateEvent(type, url)}
            onSelectMessage={(id) => void onSelectMessage(id)}
            onDeleteMessage={(id) => void onDeleteMessage(id)}
            onClearAllMessages={() => void onClearAllMessages()}
          />
        )}

        {viewMode === "activity" && (
          <ActivityView
            busy={busy}
            deliveries={deliveries}
            onRetry={(eventId) => void onRetry(eventId)}
            selectedDetail={selectedDetail}
          />
        )}

        {viewMode === "settings" && (
          <SettingsView
            busy={busy}
            apiKey={apiKey}
            onSaveApiKey={onSaveApiKey}
            webhookConfig={webhookConfig}
            onRefreshWebhookConfig={() => void loadWebhookStatus()}
            onSaveWebhookConfig={(config) => void onSaveWebhookConfig(config)}
          />
        )}
      </section>

      {toast && (
        <div
          className={`toast toast-${toast.variant}`}
          role={toast.variant === "error" ? "alert" : "status"}
          aria-live={toast.variant === "error" ? "assertive" : "polite"}
        >
          <div className="toast-icon" aria-hidden="true">
            {toast.variant === "success" ? (
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path d="M20 6L9 17l-5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path d="M12 8v5M12 17h.01M10.3 4.4 2.7 17.6A2 2 0 0 0 4.4 20h15.2a2 2 0 0 0 1.7-2.4L13.7 4.4a2 2 0 0 0-3.4 0Z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
          <div className="toast-copy">
            <strong>{toast.title}</strong>
            <span>{toast.message}</span>
          </div>
          <button type="button" className="toast-close" onClick={() => setToast(null)} aria-label="Dismiss notification">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      )}
    </main>
  );
}

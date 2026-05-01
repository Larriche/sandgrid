import { useEffect, useMemo, useState } from "react";
import { createApiClient } from "./api";
import { ActivityView } from "./views/ActivityView";
import { InboxView } from "./views/InboxView";
import { SettingsView } from "./views/SettingsView";
import { MainHeader } from "./components/MainHeader";
import { Sidebar } from "./components/Sidebar";
import type { MessageDetail, MessageSummary, ViewMode, WebhookConfig, WebhookDelivery } from "./types";

const DEFAULT_API_KEY = "SG.local-dev-key";

function readStorage(key: string, fallback: string): string {
  return localStorage.getItem(key) ?? fallback;
}

export function App() {
  const [apiKey, setApiKey] = useState(() => readStorage("sandgrid.apiKey", DEFAULT_API_KEY));
  const [viewMode, setViewMode] = useState<ViewMode>("inbox");
  const [messages, setMessages] = useState<MessageSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<MessageDetail | null>(null);
  const [webhookConfig, setWebhookConfig] = useState<WebhookConfig | null>(null);
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([]);
  const [statusText, setStatusText] = useState("Ready");
  const [busy, setBusy] = useState(false);

  const api = useMemo(() => createApiClient(apiKey), [apiKey]);

  useEffect(() => { localStorage.setItem("sandgrid.apiKey", apiKey); }, [apiKey]);

  async function loadMessages() {
    setBusy(true);
    try {
      const data = await api.getMessages();
      setMessages(data.messages);

      if (data.messages.length === 0) {
        setSelectedId(null);
        setSelectedDetail(null);
        setStatusText("Loaded 0 messages");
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
      setStatusText(`Loaded ${data.messages.length} messages`);
    } catch (error) {
      setStatusText(error instanceof Error ? error.message : "Failed to load messages");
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
      setStatusText(`Loaded message ${messageId}`);
    } catch (error) {
      setStatusText(error instanceof Error ? error.message : "Failed to load message detail");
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
      setStatusText("Loaded webhook status");
    } catch (error) {
      setStatusText(error instanceof Error ? error.message : "Failed to load webhook status");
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
      setStatusText(`Created ${eventType} event`);
      await loadWebhookStatus();
    } catch (error) {
      setStatusText(error instanceof Error ? error.message : "Failed to create event");
    } finally {
      setBusy(false);
    }
  }

  async function onSaveWebhookConfig(nextConfig: WebhookConfig) {
    setBusy(true);
    try {
      const result = await api.saveWebhookConfig(nextConfig);
      setWebhookConfig(result.config);
      setStatusText("Webhook config updated");
      await loadWebhookStatus();
    } catch (error) {
      setStatusText(error instanceof Error ? error.message : "Failed to save webhook config");
    } finally {
      setBusy(false);
    }
  }

  async function onRetry(eventId: string) {
    setBusy(true);
    try {
      await api.retryEvent(eventId);
      setStatusText(`Retried event ${eventId}`);
      await loadWebhookStatus();
    } catch (error) {
      setStatusText(error instanceof Error ? error.message : "Failed to retry event");
    } finally {
      setBusy(false);
    }
  }

  function onSaveApiKey(value: string) {
    setApiKey(value);
    setStatusText("API key saved");
  }

  useEffect(() => { void loadMessages(); }, []);

  useEffect(() => {
    if ((viewMode === "settings" || viewMode === "activity") && !webhookConfig) {
      void loadWebhookStatus();
    }
  }, [viewMode, webhookConfig]);

  const headerSubtitle = useMemo(() => {
    const lowercaseStatus = statusText.toLowerCase();
    const isErrorStatus =
      lowercaseStatus.includes("failed") || lowercaseStatus.includes("unauthorized") || /^\d{3}\s/.test(statusText);
    if (isErrorStatus) return statusText;

    if (viewMode === "inbox") {
      const count = messages.length;
      return count === 0 ? "No captured messages yet" : `${count} captured message${count === 1 ? "" : "s"}`;
    }
    if (viewMode === "activity") {
      const count = deliveries.length;
      return `${count} webhook delivery attempt${count === 1 ? "" : "s"}`;
    }
    return `Webhook ${webhookConfig?.enabled ? "enabled" : "disabled"}`;
  }, [deliveries.length, messages.length, statusText, viewMode, webhookConfig?.enabled]);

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
    </main>
  );
}

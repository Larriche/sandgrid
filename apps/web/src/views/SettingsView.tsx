import { useEffect, useState } from "react";
import type { WebhookConfig } from "../types";

type SettingsViewProps = {
  busy: boolean;
  apiKey: string;
  onSaveApiKey: (value: string) => void;
  webhookConfig: WebhookConfig | null;
  onRefreshWebhookConfig: () => void;
  onSaveWebhookConfig: (config: WebhookConfig) => void;
};

export function SettingsView(props: SettingsViewProps) {
  const {
    busy,
    apiKey,
    onSaveApiKey,
    webhookConfig,
    onRefreshWebhookConfig,
    onSaveWebhookConfig,
  } = props;
  const [apiKeyDraft, setApiKeyDraft] = useState(apiKey);
  const [isEditingApiKey, setIsEditingApiKey] = useState(false);
  const [webhookDraft, setWebhookDraft] = useState<WebhookConfig | null>(webhookConfig);

  useEffect(() => {
    if (!isEditingApiKey) setApiKeyDraft(apiKey);
  }, [apiKey, isEditingApiKey]);

  useEffect(() => {
    setWebhookDraft(webhookConfig);
  }, [webhookConfig]);

  function onApiKeyIconClick() {
    if (isEditingApiKey) {
      onSaveApiKey(apiKeyDraft);
      setIsEditingApiKey(false);
      return;
    }
    setIsEditingApiKey(true);
  }

  function onSaveWebhookSettings() {
    if (webhookDraft) onSaveWebhookConfig(webhookDraft);
  }

  return (
    <section className="view-single">
      <div className="card settings-card">
        <form onSubmit={(e) => e.preventDefault()}>

          <div className="settings-section">
            <div className="settings-section-header">
              <div>
                <h3>API Connection</h3>
                <p className="muted">The bearer token your app uses to send mail to SandGrid.</p>
              </div>
            </div>
            <label className="settings-field-label">
              API Key
              <div className="api-key-input-row">
                <input
                  value={apiKeyDraft}
                  onChange={(e) => setApiKeyDraft(e.target.value)}
                  readOnly={!isEditingApiKey}
                />
                <button
                  type="button"
                  className="icon-action-button"
                  onClick={onApiKeyIconClick}
                  aria-label={isEditingApiKey ? "Save API key" : "Edit API key"}
                  title={isEditingApiKey ? "Save API key" : "Edit API key"}
                >
                  {isEditingApiKey ? (
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                      <path d="M20 6L9 17l-5-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                      <path d="M12 20h9M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </button>
              </div>
            </label>
          </div>

          <div className="settings-section settings-section--last">
            <div className="settings-section-header">
              <div>
                <h3>Webhook Settings</h3>
                <p className="muted">Where SandGrid dispatches email events.</p>
              </div>
              <button type="button" className="tab-button" disabled={busy} onClick={onRefreshWebhookConfig}>
                Refresh
              </button>
            </div>

            {webhookDraft ? (
              <>
                <label className="settings-field-label">
                  Target URL
                  <input
                    value={webhookDraft.targetUrl ?? ""}
                    onChange={(e) =>
                      setWebhookDraft({ ...webhookDraft, targetUrl: e.target.value.length > 0 ? e.target.value : null })
                    }
                  />
                </label>

                <div className="settings-fields-row">
                  <label className="settings-field-label">
                    Auth Header
                    <input
                      value={webhookDraft.authHeader ?? ""}
                      onChange={(e) =>
                        setWebhookDraft({ ...webhookDraft, authHeader: e.target.value.length > 0 ? e.target.value : null })
                      }
                      placeholder="Bearer local-test-token"
                    />
                  </label>

                  <label className="settings-field-label">
                    Timeout (ms)
                    <input
                      type="number"
                      min={100}
                      max={30000}
                      value={webhookDraft.timeoutMs}
                      onChange={(e) =>
                        setWebhookDraft({ ...webhookDraft, timeoutMs: Number(e.target.value) || webhookDraft.timeoutMs })
                      }
                    />
                  </label>
                </div>

                <label className="settings-toggle-row">
                  <div className="settings-toggle-label">
                    <span>Enable webhook dispatching</span>
                    <span className="muted">Events will be posted to the target URL above</span>
                  </div>
                  <input
                    type="checkbox"
                    className="settings-toggle-checkbox"
                    checked={webhookDraft.enabled}
                    onChange={(e) => setWebhookDraft({ ...webhookDraft, enabled: e.target.checked })}
                  />
                </label>

                <div className="settings-actions">
                  <button type="button" className="settings-save-button" disabled={busy} onClick={onSaveWebhookSettings}>
                    Save Webhook Settings
                  </button>
                </div>
              </>
            ) : (
              <p className="muted">Webhook config not loaded yet.</p>
            )}
          </div>

        </form>
      </div>
    </section>
  );
}

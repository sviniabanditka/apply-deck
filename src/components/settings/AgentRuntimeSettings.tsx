"use client";
import { useEffect, useState, useTransition } from "react";
import {
  getRuntimeSettings,
  listRuntimeModels,
  saveRuntimeSettings,
} from "@/actions/workflow.actions";
import { AgentRuntimeSettingsView } from "@/models/workflow.model";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

// Which runtime executes agent workflows: built-in AI providers, or an
// OpenCode server using the user's subscription.
const AgentRuntimeSettingsPanel = () => {
  const [settings, setSettings] = useState<AgentRuntimeSettingsView | null>(null);
  const [runtime, setRuntime] = useState<"builtin" | "opencode">("builtin");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [token, setToken] = useState("");
  const [models, setModels] = useState<{ id: string; name: string }[]>([]);
  const [isSaving, startSaving] = useTransition();
  const [isLoadingModels, startLoadingModels] = useTransition();

  useEffect(() => {
    getRuntimeSettings().then((result) => {
      if (result.success && result.data) {
        const data = result.data;
        setSettings(data);
        setRuntime(data.runtime);
        setBaseUrl(data.opencodeBaseUrl);
        setModel(data.opencodeModel);
      }
    });
  }, []);

  const onSaveRuntime = () => {
    startSaving(async () => {
      const result = await saveRuntimeSettings({
        runtime,
        opencodeBaseUrl: baseUrl,
        opencodeModel: model,
        opencodeToken: token || undefined,
      });
      if (result.success && result.data) {
        setSettings(result.data);
        setToken("");
        toastSuccess("Runtime settings saved.");
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  const onLoadModels = () => {
    startLoadingModels(async () => {
      const result = await listRuntimeModels(runtime);
      if (result.success && result.data) {
        setModels(result.data);
        if (result.data.length === 0) {
          toastError("The runtime returned no models.");
        }
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Agent runtime</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-2 sm:max-w-xs">
          <Label htmlFor="runtime">Runtime</Label>
          <select
            id="runtime"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
            value={runtime}
            onChange={(event) =>
              setRuntime(event.target.value as "builtin" | "opencode")
            }
          >
            <option value="builtin">Built-in AI providers</option>
            <option value="opencode">OpenCode server</option>
          </select>
          <p className="text-xs text-muted-foreground">
            Built-in uses the provider and model above. OpenCode runs through
            your own OpenCode server, using your subscription.
          </p>
        </div>

        {runtime === "opencode" && (
          <>
            <div className="grid gap-2 sm:max-w-md">
              <Label htmlFor="baseUrl">OpenCode server URL</Label>
              <Input
                id="baseUrl"
                placeholder="http://127.0.0.1:4096"
                value={baseUrl}
                onChange={(event) => setBaseUrl(event.target.value)}
              />
            </div>
            <div className="grid gap-2 sm:max-w-md">
              <Label htmlFor="token">Server token</Label>
              <Input
                id="token"
                type="password"
                placeholder={
                  settings?.hasOpencodeToken
                    ? `Saved (…${settings.opencodeTokenLast4}) — leave empty to keep`
                    : "Bearer token, if your server requires one"
                }
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                With no token, the password of a local managed OpenCode
                service is discovered automatically.
              </p>
            </div>
            <div className="grid gap-2 sm:max-w-md">
              <Label htmlFor="model">Model</Label>
              <div className="flex gap-2">
                <Input
                  id="model"
                  placeholder="provider/model"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                />
                <Button
                  variant="outline"
                  onClick={onLoadModels}
                  disabled={isLoadingModels}
                >
                  {isLoadingModels ? "Loading…" : "Load models"}
                </Button>
              </div>
              {models.length > 0 && (
                <select
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                  value={model}
                  onChange={(event) => setModel(event.target.value)}
                >
                  <option value="">Choose a model…</option>
                  {models.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name} ({entry.id})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </>
        )}

        <div>
          <Button onClick={onSaveRuntime} disabled={isSaving}>
            {isSaving ? "Saving…" : "Save runtime"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default AgentRuntimeSettingsPanel;

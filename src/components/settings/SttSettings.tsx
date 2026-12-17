"use client";
import { useEffect, useState, useTransition } from "react";
import {
  getCopilotSttSettings,
  saveCopilotSttSettings,
} from "@/actions/copilot.actions";
import { SttConfigView } from "@/lib/copilot/settings";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

// Speech-to-text for the interview copilot: local whisper server by default,
// switchable to OpenAI Whisper or Deepgram.
const SttSettings = () => {
  const [stt, setStt] = useState<SttConfigView | null>(null);
  const [provider, setProvider] = useState<"local" | "openai" | "deepgram">(
    "local",
  );
  const [localUrl, setLocalUrl] = useState("http://127.0.0.1:8080");
  const [language, setLanguage] = useState("auto");
  const [deepgramKey, setDeepgramKey] = useState("");
  const [isSaving, startSaving] = useTransition();

  useEffect(() => {
    getCopilotSttSettings().then((result) => {
      if (result.success && result.data) {
        setStt(result.data);
        setProvider(result.data.provider);
        setLocalUrl(result.data.localUrl);
        setLanguage(result.data.language);
      }
    });
  }, []);

  const onSave = () => {
    startSaving(async () => {
      const result = await saveCopilotSttSettings({
        provider,
        localUrl,
        language,
        deepgramKey: deepgramKey || undefined,
      });
      if (result.success && result.data) {
        setStt(result.data);
        setDeepgramKey("");
        toastSuccess("STT settings saved.");
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Speech-to-text (copilot)</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="grid gap-2">
            <Label htmlFor="stt-provider">Provider</Label>
            <select
              id="stt-provider"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={provider}
              onChange={(event) =>
                setProvider(event.target.value as "local" | "openai" | "deepgram")
              }
            >
              <option value="local">Local whisper server</option>
              <option value="openai">OpenAI Whisper</option>
              <option value="deepgram">Deepgram</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="stt-language">Language</Label>
            <select
              id="stt-language"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
            >
              <option value="auto">Auto-detect</option>
              <option value="en">English</option>
              <option value="uk">Ukrainian</option>
            </select>
          </div>
          {provider === "local" && (
            <div className="grid gap-2">
              <Label htmlFor="stt-url">Whisper server URL</Label>
              <Input
                id="stt-url"
                value={localUrl}
                onChange={(event) => setLocalUrl(event.target.value)}
                placeholder="http://127.0.0.1:8080"
              />
            </div>
          )}
          {provider === "deepgram" && (
            <div className="grid gap-2">
              <Label htmlFor="stt-key">Deepgram API key</Label>
              <Input
                id="stt-key"
                type="password"
                placeholder={
                  stt?.hasDeepgramKey
                    ? `Saved (…${stt.deepgramKeyLast4}) — leave empty to keep`
                    : "Deepgram key"
                }
                value={deepgramKey}
                onChange={(event) => setDeepgramKey(event.target.value)}
              />
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          Local: run <code>whisper-server -m models/ggml-medium.en.bin --host 127.0.0.1 --port 8080</code>,
          or use the bundled whisper service in docker compose. OpenAI uses the
          key from API Keys above.
        </p>
        <div>
          <Button variant="outline" size="sm" onClick={onSave} disabled={isSaving}>
            {isSaving ? "Saving…" : "Save STT settings"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default SttSettings;

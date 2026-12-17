"use client";
import { useEffect, useState, useTransition } from "react";
import { saveCopilotModel } from "@/actions/copilot.actions";
import {
  getRuntimeSettings,
  listRuntimeModels,
} from "@/actions/workflow.actions";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { Label } from "../ui/label";

// The interview-only model: separate from the model used for job search and
// documents. Empty means "follow the workflow runtime above".
const CopilotModelSettings = () => {
  const [globalRuntime, setGlobalRuntime] = useState("builtin");
  const [copilotRuntimeSel, setCopilotRuntimeSel] = useState<
    "" | "builtin" | "opencode"
  >("");
  const [copilotModelSel, setCopilotModelSel] = useState("");
  const [ocModels, setOcModels] = useState<{ id: string; name: string }[]>([]);
  const [isSavingModel, startSavingModel] = useTransition();
  const [isLoadingModels, startLoadingModels] = useTransition();

  useEffect(() => {
    getRuntimeSettings().then((result) => {
      if (result.success && result.data) {
        setGlobalRuntime(result.data.runtime);
        setCopilotRuntimeSel(result.data.copilotRuntime);
        setCopilotModelSel(result.data.copilotModel);
      }
    });
  }, []);

  const onSaveCopilotModel = () => {
    startSavingModel(async () => {
      const result = await saveCopilotModel({
        copilotRuntime: copilotRuntimeSel,
        copilotModel: copilotModelSel,
      });
      if (result.success) toastSuccess("Interview model saved.");
      else if (!result.success) toastError(result.message);
    });
  };

  const onLoadOcModels = () => {
    const effective =
      copilotRuntimeSel || (globalRuntime as "builtin" | "opencode");
    startLoadingModels(async () => {
      const result = await listRuntimeModels(effective);
      if (result.success && result.data) {
        setOcModels(result.data);
        if (result.data.length === 0) {
          toastError(
            "No models returned. For OpenCode check the server URL above.",
          );
        }
      } else if (!result.success) {
        toastError(result.message);
      }
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Interview model</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-xs text-muted-foreground">
          Used only by the interview copilot (live suggestions, mock
          interviews, debrief). Empty means: follow the workflow runtime (
          {globalRuntime}).
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="copilot-runtime">Runtime</Label>
            <select
              id="copilot-runtime"
              className="h-10 rounded-md border border-input bg-background px-3 text-sm"
              value={copilotRuntimeSel}
              onChange={(event) =>
                setCopilotRuntimeSel(
                  event.target.value as "" | "builtin" | "opencode",
                )
              }
            >
              <option value="">Follow workflows</option>
              <option value="builtin">Built-in AI providers</option>
              <option value="opencode">OpenCode server</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="copilot-model">Model</Label>
            <div className="flex gap-2">
              <Input
                id="copilot-model"
                list="copilot-oc-models"
                placeholder={
                  (copilotRuntimeSel || globalRuntime) === "opencode"
                    ? "provider/model, e.g. opencode-go/muse-ember-1.1-free"
                    : "provider/model, e.g. ollama/qwen3:30b-a3b"
                }
                value={copilotModelSel}
                onChange={(event) => setCopilotModelSel(event.target.value)}
              />
              <datalist id="copilot-oc-models">
                {ocModels.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.name}
                  </option>
                ))}
              </datalist>
              <Button
                variant="outline"
                onClick={onLoadOcModels}
                disabled={isLoadingModels}
              >
                {isLoadingModels ? "…" : "Load"}
              </Button>
            </div>
          </div>
        </div>
        <div>
          <Button
            variant="outline"
            size="sm"
            onClick={onSaveCopilotModel}
            disabled={isSavingModel}
          >
            {isSavingModel ? "Saving…" : "Save interview model"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
};

export default CopilotModelSettings;

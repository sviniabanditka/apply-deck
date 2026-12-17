import {
  copilotModelLabel,
  parseCopilotModel,
  resolveCopilotRun,
} from "@/lib/copilot/model";
import { AgentRuntimeSettingsView } from "@/models/workflow.model";

const view = (
  overrides: Partial<AgentRuntimeSettingsView> = {},
): AgentRuntimeSettingsView => ({
  runtime: "builtin",
  opencodeBaseUrl: "http://127.0.0.1:4096",
  opencodeModel: "",
  copilotRuntime: "",
  copilotModel: "",
  hasOpencodeToken: false,
  ...overrides,
});

describe("copilot.model resolution", () => {
  it("follows the global runtime when no override is set", () => {
    expect(resolveCopilotRun(view())).toEqual({
      runtimeId: "builtin",
      model: undefined,
      provider: undefined,
    });
    expect(
      resolveCopilotRun(view({ runtime: "opencode", opencodeModel: "oc/go-model" })),
    ).toEqual({ runtimeId: "opencode", model: "oc/go-model" });
  });

  it("interview override wins over the workflow runtime", () => {
    const resolved = resolveCopilotRun(
      view({
        runtime: "builtin",
        copilotRuntime: "opencode",
        copilotModel: "opencode-go/muse-ember-1.1-free",
      }),
    );
    expect(resolved).toEqual({
      runtimeId: "opencode",
      model: "opencode-go/muse-ember-1.1-free",
    });
  });

  it("parses provider/model for builtin, keeping slashes in the model", () => {
    expect(parseCopilotModel("ollama/qwen3:30b-a3b")).toEqual({
      provider: "ollama",
      model: "qwen3:30b-a3b",
    });
    expect(parseCopilotModel("openrouter/openai/gpt-4o")).toEqual({
      provider: "openrouter",
      model: "openai/gpt-4o",
    });
    expect(parseCopilotModel("qwen3:30b-a3b")).toEqual({
      model: "qwen3:30b-a3b",
    });
    expect(parseCopilotModel("  ")).toEqual({});
  });

  it("labels who generated a result", () => {
    const resolved = resolveCopilotRun(
      view({ copilotModel: "ollama/qwen3:30b-a3b" }),
    );
    expect(copilotModelLabel(resolved, "ollama/qwen3:30b-a3b")).toBe(
      "ollama/qwen3:30b-a3b",
    );
    expect(copilotModelLabel(resolved, undefined)).toBe(
      "ollama/qwen3:30b-a3b",
    );
    expect(
      copilotModelLabel(
        resolveCopilotRun(view({ copilotRuntime: "opencode" })),
        undefined,
      ),
    ).toBe("opencode (server default)");
  });
});

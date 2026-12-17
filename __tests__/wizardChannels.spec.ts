import {
  buildSharedSourceConfig,
  configuredSourceBoards,
  deriveSharedOptions,
  hasSourceChannel,
  toggleSourceChannel,
} from "@/components/automations/automation-wizard/wizardConfig";
import { EMPTY_PORTAL } from "@/components/automations/automation-wizard/wizardConfig";

describe("wizard multi-channel helpers", () => {
  it("adds an empty default config when toggling a channel on", () => {
    const next = toggleSourceChannel(undefined, "dou", true);
    expect(hasSourceChannel(next, "dou")).toBe(true);
    expect(next?.dou).toEqual(EMPTY_PORTAL);
  });

  it("removes only the toggled channel", () => {
    const withTwo = {
      lever: { companies: [{ name: "Acme", token: "acme" }] },
      dou: { queries: [{ keywords: "PHP" }] },
    } as any;
    const next = toggleSourceChannel(withTwo, "lever", false);
    expect(hasSourceChannel(next, "lever")).toBe(false);
    expect(hasSourceChannel(next, "dou")).toBe(true);
    // Original object untouched.
    expect(hasSourceChannel(withTwo, "lever")).toBe(true);
  });

  it("keeps an existing config when re-toggling on", () => {
    const existing = {
      linkedin: { queries: [{ keywords: "Go" }] },
    } as any;
    const next = toggleSourceChannel(existing, "linkedin", true);
    expect(next?.linkedin).toEqual({ queries: [{ keywords: "Go" }] });
  });

  it("counts only channels with actual items as configured", () => {
    expect(
      configuredSourceBoards({
        lever: { companies: [] },
        dou: { queries: [{ keywords: "PHP" }] },
        greenhouse: { companies: [{ name: "Beta", token: "beta" }] },
      } as any),
    ).toEqual(["greenhouse", "dou"]);
  });
});

describe("shared search options", () => {
  const opts = {
    phrases: ["PHP Laravel", "Senior Backend"],
    location: "Ukraine",
    remote: "remote" as const,
    limit: 15,
    jobageDays: 14,
    topK: 7,
    saveUnanalyzed: false,
  };

  it("applies one phrase set to every selected channel, preserving companies", () => {
    const built: any = buildSharedSourceConfig(
      {
        lever: { companies: [{ name: "Acme", token: "acme" }] },
        dou: { queries: [{ keywords: "old" }] },
        linkedin: { queries: [{ keywords: "old" }] },
      } as any,
      opts,
    );

    expect(built.lever.companies).toEqual([{ name: "Acme", token: "acme" }]);
    expect(built.lever.targetTitles).toEqual(["PHP Laravel", "Senior Backend"]);
    expect(built.dou.queries).toEqual([
      {
        keywords: "PHP Laravel",
        location: "Ukraine",
        remote: "remote",
        limit: 15,
        jobageDays: 14,
      },
      {
        keywords: "Senior Backend",
        location: "Ukraine",
        remote: "remote",
        limit: 15,
        jobageDays: 14,
      },
    ]);
    expect(built.linkedin.queries).toHaveLength(2);
    expect(built.dou.topK).toBe(7);
    expect(built.dou.saveUnanalyzed).toBe(false);
  });

  it("derives shared options back from a built config", () => {
    const built: any = buildSharedSourceConfig(
      { dou: { queries: [{ keywords: "x" }] } } as any,
      opts,
    );
    const derived = deriveSharedOptions(built);
    expect(derived.phrases).toEqual(["PHP Laravel", "Senior Backend"]);
    expect(derived.location).toBe("Ukraine");
    expect(derived.remote).toBe("remote");
    expect(derived.limit).toBe(15);
    expect(derived.topK).toBe(7);
  });
});

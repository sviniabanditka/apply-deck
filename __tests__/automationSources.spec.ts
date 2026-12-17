import { resolveAutomationSources } from "@/lib/scraper/automation-run/config";
import { aggregateSourceOutcomes } from "@/lib/scraper/automation-run/atsRun";

describe("resolveAutomationSources", () => {
  it("returns the single configured board", () => {
    const sources = resolveAutomationSources(
      JSON.stringify({
        lever: { companies: [{ name: "Acme", token: "acme" }] },
      }),
      "lever",
    );
    expect(sources).toEqual([{ board: "lever", kind: "ats" }]);
  });

  it("returns every configured channel, primary first", () => {
    const sources = resolveAutomationSources(
      JSON.stringify({
        greenhouse: { companies: [{ name: "Beta", token: "beta" }] },
        linkedin: { queries: [{ keywords: "PHP" }] },
        lever: { companies: [{ name: "Acme", token: "acme" }] },
      }),
      "lever",
    );
    expect(sources).toEqual([
      { board: "lever", kind: "ats" },
      { board: "greenhouse", kind: "ats" },
      { board: "linkedin", kind: "portal" },
    ]);
  });

  it("ignores empty boards and bad JSON", () => {
    expect(
      resolveAutomationSources(
        JSON.stringify({ lever: { companies: [] }, freehire: { queries: [] } }),
        "lever",
      ),
    ).toEqual([]);
    expect(resolveAutomationSources("not json", "lever")).toEqual([]);
    expect(resolveAutomationSources(null, "lever")).toEqual([]);
  });
});

describe("aggregateSourceOutcomes", () => {
  const part = (overrides = {}) => ({
    status: "completed" as const,
    jobsSearched: 0,
    jobsDeduplicated: 0,
    jobsProcessed: 0,
    jobsMatched: 0,
    jobsSaved: 0,
    ...overrides,
  });

  it("sums counts and merges funnels by stage", () => {
    const merged = aggregateSourceOutcomes([
      part({
        jobsSearched: 10,
        jobsSaved: 2,
        funnelStats: JSON.stringify([
          { key: "fetched", label: "Fetched", count: 10 },
          { key: "analyzed", label: "Analyzed", count: 3 },
        ]),
      }),
      part({
        jobsSearched: 4,
        jobsSaved: 1,
        funnelStats: JSON.stringify([
          { key: "fetched", label: "Fetched", count: 4 },
          { key: "analyzed", label: "Analyzed", count: 1 },
        ]),
      }),
    ]);

    expect(merged.status).toBe("completed");
    expect(merged.jobsSearched).toBe(14);
    expect(merged.jobsSaved).toBe(3);
    expect(JSON.parse(merged.funnelStats!)).toEqual([
      { key: "fetched", label: "Fetched", count: 14 },
      { key: "analyzed", label: "Analyzed", count: 4 },
    ]);
  });

  it("degrades status when a source fails or is cancelled", () => {
    expect(
      aggregateSourceOutcomes([part(), part({ status: "failed" })]).status,
    ).toBe("completed_with_errors");
    expect(
      aggregateSourceOutcomes([part({ status: "failed" }), part({ status: "failed" })])
        .status,
    ).toBe("failed");
    expect(
      aggregateSourceOutcomes([part(), part({ status: "cancelled" })]).status,
    ).toBe("cancelled");
  });
});

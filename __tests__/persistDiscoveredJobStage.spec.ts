import { persistDiscoveredJob } from "@/lib/scraper/automation-run/persist";
import { mapScrapedJobToJobRecord } from "@/lib/scraper/mapper";
import db from "@/lib/db";
import { resolveStageTypeForStatusId } from "@/lib/jobs/resolve";
import { UNANALYZED_MATCH_MARKER } from "@/actions/job/shared";

vi.mock("@/lib/db", () => ({
  default: { job: { create: vi.fn() }, jobStage: { create: vi.fn() } },
}));
vi.mock("@/lib/scraper/mapper", () => ({ mapScrapedJobToJobRecord: vi.fn() }));
vi.mock("@/lib/jobs/resolve", () => ({
  resolveStageTypeForStatusId: vi.fn(),
}));

const mockDb = db as any;
const createdAt = new Date("2026-09-19T00:00:00Z");

const automation = { id: "a1", userId: "u1", jobBoard: "greenhouse" } as any;
const job = {
  title: "Engineer",
  company: "Acme",
  location: "Remote",
  description: "Build things",
  url: "https://boards.greenhouse.io/acme/jobs/1",
} as any;

beforeEach(() => {
  vi.clearAllMocks();
  (resolveStageTypeForStatusId as any).mockResolvedValue("t-new");
  (mapScrapedJobToJobRecord as any).mockResolvedValue({
    statusId: "s-new",
    createdAt,
    tags: { connect: [] },
  });
  mockDb.job.create.mockResolvedValue({ id: "j1", createdAt });
});

describe("persistDiscoveredJob", () => {
  it("gives a discovered job its first current stage", async () => {
    const res = await persistDiscoveredJob(automation, job, 50, {}, []);

    expect(res.saved).toBe(true);
    expect(resolveStageTypeForStatusId).toHaveBeenCalledWith("s-new", "u1");
    expect(mockDb.job.create.mock.calls[0][0].data.stages).toEqual({
      create: { stageTypeId: "t-new", occurredAt: createdAt, isCurrent: true },
    });
  });

  // A concurrent run won the dedup race. The stage rides on the same
  // statement, so it goes down with the job rather than orphaning.
  it("saves nothing when the unique index refuses the job", async () => {
    mockDb.job.create.mockRejectedValue({ code: "P2002" });

    const res = await persistDiscoveredJob(automation, job, 50, {}, []);

    expect(res.saved).toBe(false);
  });

  // The jobs list Match sort filters on this substring of matchData.
  it("writes the unanalysed marker the jobs list sort filters on", async () => {
    await persistDiscoveredJob(automation, job, 50, { analyzed: false }, []);

    expect(mapScrapedJobToJobRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        matchData: expect.stringContaining(UNANALYZED_MATCH_MARKER),
      }),
    );
  });

  // A multi-source automation has one primary board (say djinni) but runs
  // each configured source separately; a jobico listing must be tagged jobico
  // rather than inheriting the primary board.
  it("uses the source board that produced the listing, not the automation's primary board", async () => {
    const multiSourceAutomation = {
      ...automation,
      jobBoard: "djinni",
      sourceConfig: JSON.stringify({ jobico: { queries: [] } }),
    } as any;
    const jobicoJob = {
      ...job,
      url: "https://jobico.io/jobs/product-engineer-1",
    };

    await persistDiscoveredJob(
      multiSourceAutomation,
      jobicoJob,
      50,
      {},
      [],
      "jobico",
    );

    expect(mapScrapedJobToJobRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        scrapedJob: expect.objectContaining({
          sourceBoard: "jobico",
          sourceUrl: "https://jobico.io/jobs/product-engineer-1",
        }),
      }),
    );
  });
});

import {
  getCorpusStats,
  reindexCorpus,
  searchKnowledge,
} from "@/actions/retrieval.actions";
import { getEmbeddingProvider } from "@/lib/retrieval/embeddings";
import { convertResumeToText } from "@/lib/ai/tools/preprocessing";
import { getCurrentUser } from "@/utils/user.utils";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

vi.mock("@prisma/client", () => {
  const mPrismaClient = {
    candidateProfile: { findUnique: vi.fn() },
    resume: { findMany: vi.fn() },
    applicationDocument: { findMany: vi.fn() },
    job: { findMany: vi.fn() },
    question: { findMany: vi.fn() },
    note: { findMany: vi.fn() },
    jobStage: { findMany: vi.fn() },
    corpusChunk: {
      deleteMany: vi.fn(),
      createMany: vi.fn(),
      findMany: vi.fn(),
    },
  };
  return { PrismaClient: vi.fn(function () { return mPrismaClient; }) };
});

vi.mock("@/utils/user.utils", () => ({ getCurrentUser: vi.fn() }));
vi.mock("@/lib/retrieval/embeddings", () => ({ getEmbeddingProvider: vi.fn() }));
vi.mock("@/lib/ai/tools/preprocessing", () => ({
  convertResumeToText: vi.fn(),
}));

const emptyAll = () => {
  (prisma.candidateProfile.findUnique as any).mockResolvedValue(null);
  (prisma.resume.findMany as any).mockResolvedValue([]);
  (prisma.applicationDocument.findMany as any).mockResolvedValue([]);
  (prisma.job.findMany as any).mockResolvedValue([]);
  (prisma.question.findMany as any).mockResolvedValue([]);
  (prisma.note.findMany as any).mockResolvedValue([]);
  (prisma.jobStage.findMany as any).mockResolvedValue([]);
};

describe("retrieval.actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    emptyAll();
    (getCurrentUser as any).mockResolvedValue({ id: "user-id" });
    (prisma.corpusChunk.deleteMany as any).mockResolvedValue({ count: 0 });
    (prisma.corpusChunk.createMany as any).mockResolvedValue({ count: 1 });
  });

  describe("reindexCorpus", () => {
    it("chunks sources and stores embeddings", async () => {
      (prisma.candidateProfile.findUnique as any).mockResolvedValue({
        id: "cp-1",
        profileMarkdown: "PHP Laravel MySQL",
        behavioralMarkdown: "",
        writingStyleMarkdown: "",
      });
      (getEmbeddingProvider as any).mockResolvedValue({
        id: "ollama",
        model: "nomic",
        embed: vi.fn().mockResolvedValue([[0.1, 0.2]]),
      });

      const result = await reindexCorpus();

      expect(result.success).toBe(true);
      if (result.success && result.data) {
        expect(result.data.chunks).toBe(1);
        expect(result.data.embedded).toBe(1);
        expect(result.data.embeddingModel).toBe("ollama/nomic");
      }
      expect(prisma.corpusChunk.createMany).toHaveBeenCalledWith({
        data: [
          expect.objectContaining({
            userId: "user-id",
            sourceType: "profile",
            embedding: JSON.stringify([0.1, 0.2]),
          }),
        ],
      });
    });

    it("indexes keyword-only when no embedding provider exists", async () => {
      (prisma.candidateProfile.findUnique as any).mockResolvedValue({
        id: "cp-1",
        profileMarkdown: "PHP Laravel",
        behavioralMarkdown: "",
        writingStyleMarkdown: "",
      });
      (getEmbeddingProvider as any).mockResolvedValue(null);

      const result = await reindexCorpus();

      expect(result.success).toBe(true);
      if (result.success && result.data) {
        expect(result.data.embedded).toBe(0);
        expect(result.data.warning).toMatch(/keyword-only/);
      }
      const data = (prisma.corpusChunk.createMany as any).mock.calls[0][0].data;
      expect(data[0].embedding).toBeNull();
    });

    it("degrades to keyword-only when embedding fails", async () => {
      (prisma.candidateProfile.findUnique as any).mockResolvedValue({
        id: "cp-1",
        profileMarkdown: "PHP",
        behavioralMarkdown: "",
        writingStyleMarkdown: "",
      });
      (getEmbeddingProvider as any).mockResolvedValue({
        id: "ollama",
        model: "nomic",
        embed: vi.fn().mockRejectedValue(new Error("connection refused")),
      });

      const result = await reindexCorpus();

      expect(result.success).toBe(true);
      if (result.success && result.data) {
        expect(result.data.embedded).toBe(0);
        expect(result.data.warning).toMatch(/connection refused/);
      }
    });
  });

  describe("searchKnowledge", () => {
    it("ranks stored chunks by keyword when there is no embedding", async () => {
      (getEmbeddingProvider as any).mockResolvedValue(null);
      (prisma.corpusChunk.findMany as any).mockResolvedValue([
        {
          id: "c1",
          sourceType: "question",
          sourceId: "q1",
          title: "Rate limiter",
          content: "Design a rate limiter with Redis",
          embedding: null,
          embeddingModel: null,
          updatedAt: new Date(),
        },
        {
          id: "c2",
          sourceType: "note",
          sourceId: "n1",
          title: "Note",
          content: "Unrelated note",
          embedding: null,
          embeddingModel: null,
          updatedAt: new Date(),
        },
      ]);

      const result = await searchKnowledge("Redis rate limiter");

      expect(result.success).toBe(true);
      if (result.success && result.data) {
        expect(result.data[0].id).toBe("c1");
        expect(result.data[0].vectorScore).toBeNull();
        expect(result.data[0].snippet).toContain("Redis");
      }
    });

    it("returns nothing for a one-character query", async () => {
      const result = await searchKnowledge("a");
      expect(result).toEqual({ success: true, data: [] });
      expect(prisma.corpusChunk.findMany).not.toHaveBeenCalled();
    });
  });

  describe("getCorpusStats", () => {
    it("aggregates chunks by source type", async () => {
      (prisma.corpusChunk.findMany as any).mockResolvedValue([
        { sourceType: "profile", embedding: "[1]", embeddingModel: "ollama/nomic" },
        { sourceType: "job", embedding: null, embeddingModel: null },
        { sourceType: "job", embedding: null, embeddingModel: null },
      ]);

      const result = await getCorpusStats();

      expect(result.success).toBe(true);
      if (result.success && result.data) {
        expect(result.data.total).toBe(3);
        expect(result.data.embedded).toBe(1);
        expect(result.data.byType).toEqual({ profile: 1, job: 2 });
        expect(result.data.embeddingModel).toBe("ollama/nomic");
      }
    });
  });
});

"use server";
import prisma from "@/lib/db";
import { handleError } from "@/lib/utils";
import { requireUser } from "./shared";
import { convertResumeToText } from "@/lib/ai/tools/preprocessing";
import { resumeDetailInclude } from "@/lib/jobs/resumeDetailInclude";
import { draftToText } from "@/lib/prep";
import { chunkText, hashContent } from "@/lib/retrieval/chunk";
import { getEmbeddingProvider } from "@/lib/retrieval/embeddings";
import { searchKnowledgeForUser } from "@/lib/retrieval/search";
import {
  CorpusSource,
  CorpusStats,
  KnowledgeHit,
  ReindexResult,
} from "@/models/knowledge.model";
import type { ActionResult } from "@/models/action.model";

const MAX_CHUNKS = 3000;
const EMBED_BATCH = 32;

const parseJson = (value: string | null): any => {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
};

const stripHtml = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

// Everything the user knows about their own job search, flattened into
// (source, text) pairs. Bounded reads: this is a personal corpus, not a crawler.
const loadSources = async (userId: string): Promise<CorpusSource[]> => {
  const sources: CorpusSource[] = [];

  const candidate = await prisma.candidateProfile.findUnique({
    where: { userId },
  });
  if (candidate) {
    const entries: [string, string, string][] = [
      ["profile", "Candidate profile", candidate.profileMarkdown],
      ["behavioral", "Behavioral profile", candidate.behavioralMarkdown],
      ["writing", "Writing style", candidate.writingStyleMarkdown],
    ];
    for (const [key, title, text] of entries) {
      if (text?.trim()) {
        sources.push({
          sourceType: "profile",
          sourceId: `${candidate.id}:${key}`,
          title,
          text,
        });
      }
    }
  }

  const resumes = await prisma.resume.findMany({
    where: { profile: { userId } },
    include: resumeDetailInclude,
  });
  for (const resume of resumes) {
    const text = await convertResumeToText(resume as any);
    if (text.trim()) {
      sources.push({
        sourceType: "resume",
        sourceId: resume.id,
        title: `Resume: ${resume.title}`,
        text,
      });
    }
  }

  const documents = await prisma.applicationDocument.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  for (const document of documents) {
    const text = draftToText(document.kind, parseJson(document.source));
    if (text.trim()) {
      sources.push({
        sourceType: "document",
        sourceId: document.id,
        title: document.title,
        text,
      });
    }
  }

  const jobs = await prisma.job.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: { JobTitle: true, Company: true, Notes: true },
  });
  for (const job of jobs) {
    const text = [
      job.JobTitle?.label,
      job.Company?.label,
      stripHtml(job.description ?? ""),
      ...job.Notes.map((note) => note.content),
    ]
      .filter(Boolean)
      .join("\n\n");
    if (text.trim()) {
      sources.push({
        sourceType: "job",
        sourceId: job.id,
        title: `${job.JobTitle?.label ?? "Job"}${
          job.Company?.label ? ` · ${job.Company.label}` : ""
        }`,
        text,
      });
    }
  }

  const questions = await prisma.question.findMany({
    where: { createdBy: userId },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  for (const question of questions) {
    const answer =
      question.answer && question.answer.trim() !== "TBD"
        ? question.answer
        : "";
    sources.push({
      sourceType: "question",
      sourceId: question.id,
      title: question.question.slice(0, 120),
      text: [question.question, answer].filter(Boolean).join("\n\n"),
    });
  }

  const notes = await prisma.note.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  for (const note of notes) {
    if (!note.content.trim()) continue;
    sources.push({
      sourceType: "note",
      sourceId: note.id,
      title: `Note · ${note.createdAt.toISOString().slice(0, 10)}`,
      text: note.content,
    });
  }

  const stages = await prisma.jobStage.findMany({
    where: { Job: { userId }, prepPack: { not: null } },
    select: {
      id: true,
      prepPack: true,
      StageType: { select: { label: true } },
    },
    take: 100,
  });
  for (const stage of stages) {
    const pack = parseJson(stage.prepPack);
    const stories = Array.isArray(pack?.starStories) ? pack.starStories : [];
    const text = stories
      .map(
        (story: any) =>
          `${story.title}\nS: ${story.situation}\nT: ${story.task}\nA: ${story.action}\nR: ${story.result}`,
      )
      .join("\n\n");
    if (text.trim()) {
      sources.push({
        sourceType: "star",
        sourceId: stage.id,
        title: `STAR · ${stage.StageType.label}`,
        text,
      });
    }
  }

  return sources;
};

// Rebuilds the whole index for the user: read sources, chunk, embed (best
// effort), replace. Personal scale makes delete-and-recreate the simplest
// correct strategy.
export const reindexCorpus = async (): Promise<ActionResult<ReindexResult>> => {
  try {
    const user = await requireUser();
    const sources = await loadSources(user.id);

    const chunks: {
      sourceType: string;
      sourceId: string;
      title: string;
      content: string;
      hash: string;
    }[] = [];
    outer: for (const source of sources) {
      for (const content of chunkText(source.text)) {
        chunks.push({
          sourceType: source.sourceType,
          sourceId: source.sourceId,
          title: source.title,
          content,
          hash: hashContent(content),
        });
        if (chunks.length >= MAX_CHUNKS) break outer;
      }
    }

    let vectors: (number[] | null)[] = chunks.map(() => null);
    let embeddingModel: string | null = null;
    let embedded = 0;
    let warning: string | undefined;

    const provider = await getEmbeddingProvider(user.id);
    if (!provider) {
      warning = "No embedding provider configured; indexed keyword-only.";
    } else {
      embeddingModel = `${provider.id}/${provider.model}`;
      try {
        for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
          const batch = chunks.slice(i, i + EMBED_BATCH);
          const result = await provider.embed(batch.map((chunk) => chunk.content));
          result.forEach((vector, j) => {
            vectors[i + j] = vector;
          });
          embedded += result.length;
        }
      } catch (error) {
        warning = `Embeddings unavailable (${error instanceof Error ? error.message : String(error)}); indexed keyword-only.`;
        vectors = chunks.map(() => null);
        embedded = 0;
        embeddingModel = null;
      }
    }

    await prisma.corpusChunk.deleteMany({ where: { userId: user.id } });
    if (chunks.length > 0) {
      await prisma.corpusChunk.createMany({
        data: chunks.map((chunk, index) => ({
          userId: user.id,
          ...chunk,
          embedding: vectors[index] ? JSON.stringify(vectors[index]) : null,
          embeddingModel: vectors[index] ? embeddingModel : null,
        })),
      });
    }

    return {
      success: true,
      data: { chunks: chunks.length, embedded, embeddingModel, warning },
    };
  } catch (error) {
    return handleError(error, "Failed to reindex the knowledge corpus.");
  }
};

export const searchKnowledge = async (
  query: string,
  limit = 10,
): Promise<ActionResult<KnowledgeHit[]>> => {
  try {
    const user = await requireUser();
    const data = await searchKnowledgeForUser(user.id, query, limit);
    return { success: true, data };
  } catch (error) {
    return handleError(error, "Failed to search the knowledge base.");
  }
};

export const getCorpusStats = async (): Promise<ActionResult<CorpusStats>> => {
  try {
    const user = await requireUser();
    const rows = await prisma.corpusChunk.findMany({
      where: { userId: user.id },
      select: { sourceType: true, embedding: true, embeddingModel: true },
    });

    const byType: Record<string, number> = {};
    let embedded = 0;
    let embeddingModel: string | null = null;
    for (const row of rows) {
      byType[row.sourceType] = (byType[row.sourceType] ?? 0) + 1;
      if (row.embedding) embedded++;
      if (!embeddingModel && row.embeddingModel) embeddingModel = row.embeddingModel;
    }

    return {
      success: true,
      data: { total: rows.length, embedded, byType, embeddingModel },
    };
  } catch (error) {
    return handleError(error, "Failed to read corpus stats.");
  }
};

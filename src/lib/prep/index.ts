// Builds the interview-prep prompt for one stage. Pure on purpose: the action
// only loads rows and maps them into this shape, so the prompt is unit-testable.

export interface PrepPromptInput {
  stage: {
    typeLabel: string;
    typeValue: string;
    date?: Date | null;
    format?: string | null;
    location?: string | null;
    notes?: string | null;
  };
  job: {
    title: string;
    company: string;
    description: string;
  };
  documents: { kind: string; title: string; text: string }[];
  previousStages: {
    typeLabel: string;
    outcome?: string | null;
    notes?: string | null;
  }[];
  profile: {
    profileMarkdown?: string | null;
    behavioralMarkdown?: string | null;
    writingStyleMarkdown?: string | null;
  } | null;
}

export const PREP_SYSTEM_PROMPT = [
  "You are an expert interview coach.",
  "Prepare the candidate for one specific interview stage using ONLY facts from the candidate profile.",
  "Never invent experience, employers, metrics or skills: if the profile does not support a claim, say what to check instead.",
  "Use the STAR structure for stories (situation, task, action, result).",
  "Map each likely question to the candidate's actual experience where possible.",
  "Return ONLY a JSON object, no prose around it, with this exact shape:",
  '{"summary":string,',
  '"focusAreas":string[],',
  '"likelyQuestions":[{"question":string,"category":"technical"|"behavioral"|"system-design"|"culture"|"closing",',
  '"whyAsked":string,"keyPoints":string[],"starStory":string}],',
  '"starStories":[{"title":string,"situation":string,"task":string,"action":string,"result":string}],',
  '"questionsToAsk":string[],',
  '"researchChecklist":string[],',
  '"gapsToAddress":[{"gap":string,"bridge":string}]}',
  "researchChecklist must be things the candidate should look up, never invented company facts.",
].join("\n");

const stripHtml = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

const clip = (text: string, max: number): string =>
  text.length > max ? `${text.slice(0, max)}…` : text;

const profileBlock = (profile: PrepPromptInput["profile"]): string => {
  if (!profile) return "No candidate profile stored yet.";
  return [
    profile.profileMarkdown,
    profile.behavioralMarkdown,
    profile.writingStyleMarkdown,
  ]
    .filter((section): section is string => Boolean(section?.trim()))
    .join("\n\n---\n\n");
};

export function buildStagePrepPrompt(input: PrepPromptInput): {
  system: string;
  prompt: string;
} {
  const stageLine = [
    input.stage.typeLabel,
    input.stage.date ? `on ${input.stage.date.toISOString().slice(0, 10)}` : "",
    input.stage.format ? `· ${input.stage.format}` : "",
    input.stage.location ? `· ${input.stage.location}` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const documents =
    input.documents.length === 0
      ? "None submitted yet."
      : input.documents
          .map(
            (document) =>
              `## ${document.kind}: ${document.title}\n${clip(document.text, 4000)}`,
          )
          .join("\n\n");

  const previous =
    input.previousStages.length === 0
      ? "This is the first stage."
      : input.previousStages
          .map(
            (stage) =>
              `- ${stage.typeLabel}${stage.outcome ? ` (${stage.outcome})` : ""}${
                stage.notes ? `: ${clip(stage.notes, 500)}` : ""
              }`,
          )
          .join("\n");

  const prompt = [
    "# Interview stage",
    stageLine,
    input.stage.notes ? `Stage notes: ${input.stage.notes}` : "",
    "",
    "# Job",
    `${input.job.title} at ${input.job.company}`,
    "",
    "# Job description",
    clip(stripHtml(input.job.description), 6000),
    "",
    "# Documents already submitted for this job",
    documents,
    "",
    "# Previous stages on this application",
    previous,
    "",
    "# Candidate profile",
    profileBlock(input.profile),
    "",
    "# Task",
    "Produce the prep pack for this stage as the JSON object.",
  ]
    .filter((line) => line !== "")
    .join("\n");

  return { system: PREP_SYSTEM_PROMPT, prompt };
}

// Structured drafts (CV JSON, cover letter JSON) flattened into plain text so
// they can be pasted into a prompt.
export function draftToText(kind: string, source: unknown): string {
  const data = source as any;
  if (!data) return "";
  if (kind === "cv") {
    const experience = Array.isArray(data.experience)
      ? data.experience
          .map(
            (entry: any) =>
              `${entry.title}${entry.company ? ` · ${entry.company}` : ""}\n${(
                entry.bullets ?? []
              )
                .map((bullet: string) => `- ${bullet}`)
                .join("\n")}`,
          )
          .join("\n\n")
      : "";
    return [
      data.headline,
      data.summary,
      experience,
      Array.isArray(data.skills) ? `Skills: ${data.skills.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  if (kind === "cover-letter") {
    return [
      data.greeting,
      ...(Array.isArray(data.paragraphs) ? data.paragraphs : []),
      data.closing,
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  return JSON.stringify(data);
}

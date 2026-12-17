import { draftToText, buildStagePrepPrompt } from "@/lib/prep";
import { PrepPackSchema } from "@/models/prepPack.model";

describe("prep prompt", () => {
  const input = {
    stage: {
      typeLabel: "Technical interview",
      typeValue: "technical",
      date: new Date("2026-12-10T00:00:00Z"),
      format: "Remote",
    },
    job: {
      title: "Backend Engineer",
      company: "Acme",
      description: "<p>We build <b>high-load</b> systems.</p>",
    },
    documents: [
      { kind: "cv", title: "CV · Acme", text: "10 years of PHP" },
    ],
    previousStages: [
      { typeLabel: "HR screen", outcome: "passed", notes: "Salary aligned" },
    ],
    profile: {
      profileMarkdown: "# Profile\nPHP, Laravel",
      behavioralMarkdown: "Remote-first",
      writingStyleMarkdown: null,
    },
  };

  it("includes the stage, the posting, documents, history and profile", () => {
    const { system, prompt } = buildStagePrepPrompt(input);

    expect(system).toMatch(/interview coach/);
    expect(system).toMatch(/STAR/);
    expect(system).toMatch(/Never invent/);
    expect(prompt).toContain("Technical interview");
    expect(prompt).toContain("Backend Engineer at Acme");
    expect(prompt).toContain("high-load systems");
    expect(prompt).not.toContain("<b>");
    expect(prompt).toContain("CV · Acme");
    expect(prompt).toContain("HR screen (passed): Salary aligned");
    expect(prompt).toContain("PHP, Laravel");
    expect(prompt).toContain("Remote-first");
  });

  it("says so when there is nothing yet", () => {
    const { prompt } = buildStagePrepPrompt({
      ...input,
      documents: [],
      previousStages: [],
      profile: null,
    });
    expect(prompt).toContain("None submitted yet.");
    expect(prompt).toContain("This is the first stage.");
    expect(prompt).toContain("No candidate profile stored yet.");
  });

  it("flattens a CV and a cover letter draft to text", () => {
    const cv = draftToText("cv", {
      kind: "cv",
      headline: "Backend engineer",
      summary: "10 years",
      experience: [
        { title: "Senior", company: "Acme", bullets: ["Built search", "Led 5"] },
      ],
      skills: ["PHP", "MySQL"],
    });
    expect(cv).toContain("Senior · Acme");
    expect(cv).toContain("- Built search");
    expect(cv).toContain("Skills: PHP, MySQL");

    const letter = draftToText("cover-letter", {
      kind: "cover-letter",
      greeting: "Dear team,",
      paragraphs: ["First.", "Second."],
      closing: "Best",
    });
    expect(letter).toContain("Dear team,");
    expect(letter).toContain("Second.");
  });

  it("validates a pack and fills optional arrays", () => {
    const pack = PrepPackSchema.parse({
      summary: "Prepare for system design.",
      likelyQuestions: [{ question: "Design X", category: "system-design" }],
    });
    expect(pack.focusAreas).toEqual([]);
    expect(pack.likelyQuestions[0].keyPoints).toEqual([]);
  });
});

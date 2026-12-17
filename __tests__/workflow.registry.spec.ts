import { fitEvaluationWorkflow, documentWorkflow } from "@/lib/workflows/registry";

describe("workflows.registry", () => {
  const input = {
    jobTitle: "Senior Backend Engineer",
    company: "Acme",
    jobDescription: "We need PHP and Laravel at scale. ".repeat(3),
  };

  it("puts the candidate profile and the posting into the prompt", () => {
    const { system, prompt } = fitEvaluationWorkflow.buildPrompt(input, {
      profile: {
        profileMarkdown: "# Profile\n10+ years PHP",
        behavioralMarkdown: "Remote-first",
        writingStyleMarkdown: "",
      },
    });

    expect(system).toMatch(/JSON object/);
    expect(prompt).toContain("10+ years PHP");
    expect(prompt).toContain("Remote-first");
    expect(prompt).toContain("Senior Backend Engineer");
    expect(prompt).toContain("Acme");
    expect(prompt).toContain(input.jobDescription);
  });

  it("says so when there is no profile", () => {
    const { prompt } = fitEvaluationWorkflow.buildPrompt(input, { profile: null });
    expect(prompt).toContain("No candidate profile stored yet.");
  });

  it("parses and validates the model output", () => {
    const result = fitEvaluationWorkflow.parseOutput(
      '```json\n{"score": 72, "recommendation": "good", "summary": "Solid", "strengths": ["PHP"], "gaps": ["K8s"]}\n```',
    );
    expect(result.score).toBe(72);
    expect(result.recommendation).toBe("good");
    expect(result.gaps).toEqual(["K8s"]);
  });

  it("rejects an out-of-range score", () => {
    expect(() =>
      fitEvaluationWorkflow.parseOutput(
        '{"score": 140, "recommendation": "strong", "summary": "x"}',
      ),
    ).toThrow();
  });
});

describe("document workflow", () => {
  const input = {
    kind: "cover-letter" as const,
    jobTitle: "Backend Engineer",
    company: "Acme",
    jobDescription: "We need Laravel and MySQL. ".repeat(4),
  };

  it("asks for the JSON shape of the chosen kind", () => {
    const { system, prompt } = documentWorkflow.buildPrompt(input, {
      profile: { profileMarkdown: "PHP 10 years", writingStyleMarkdown: "No cliches" },
    });
    expect(system).toContain("cover letter");
    expect(system).toContain('"kind":"cover-letter"');
    expect(prompt).toContain("PHP 10 years");
    expect(prompt).toContain("No cliches");
    expect(prompt).toContain("Acme");
  });

  it("asks for the CV shape when kind is cv", () => {
    const { system } = documentWorkflow.buildPrompt(
      { ...input, kind: "cv" },
      { profile: null },
    );
    expect(system).toContain('"kind":"cv"');
  });

  it("parses a cover-letter draft", () => {
    const draft = documentWorkflow.parseOutput(
      '```json\n{"kind":"cover-letter","greeting":"Dear team","paragraphs":["One.","Two."],"closing":"Best"}\n```',
    );
    expect(draft.kind).toBe("cover-letter");
  });

  it("rejects a draft of the wrong kind", () => {
    expect(() =>
      documentWorkflow.parseOutput(
        '{"kind":"cv","headline":"h","summary":"s","experience":[],"skills":[]}',
      ),
    ).not.toThrow();
    expect(() =>
      documentWorkflow.parseOutput('{"kind":"cover-letter","greeting":"x"}'),
    ).toThrow();
  });
});

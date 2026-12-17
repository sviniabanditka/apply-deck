import {
  buildTailoredCvTitle,
  experienceDescriptionToHtml,
  paragraphsToHtml,
  parseMasterExperience,
  pickTailoredExperience,
  selectTailoredSkills,
} from "@/lib/tailoredCv";

describe("tailoredCv helpers", () => {
  it("escapes plain text into TipTap-friendly summary paragraphs", () => {
    expect(paragraphsToHtml("Line one <b>bold</b>\n\nLine two & more")).toBe(
      "<p>Line one &lt;b&gt;bold&lt;/b&gt;</p><p>Line two &amp; more</p>",
    );
  });

  it("builds an experience description with intro and bullets", () => {
    const html = experienceDescriptionToHtml("Platform context <x>", [
      "Built the API",
      "Led 5 engineers",
    ]);
    expect(html).toBe(
      "<p>Platform context &lt;x&gt;</p><ul><li><p>Built the API</p></li><li><p>Led 5 engineers</p></li></ul>",
    );
  });

  it("parses the master resume HTML back into intro and bullets", () => {
    expect(
      parseMasterExperience(
        "<p>Role intro.</p><ul><li><p>First win</p></li><li><p>Second &amp; win</p></li></ul>",
      ),
    ).toEqual({
      intro: "Role intro.",
      bullets: ["First win", "Second & win"],
    });
  });

  it("uses the tailored entry when present and falls back to the master role otherwise", () => {
    const master = "<p>Original intro</p><ul><li><p>Original bullet</p></li></ul>";
    expect(
      pickTailoredExperience(master, { intro: "New intro", bullets: ["New bullet"] }),
    ).toEqual({
      intro: "New intro",
      bullets: ["New bullet"],
      tailored: true,
    });
    expect(pickTailoredExperience(master, { intro: " ", bullets: [] })).toEqual({
      intro: "Original intro",
      bullets: ["Original bullet"],
      tailored: false,
    });
    expect(pickTailoredExperience(master, undefined)).toEqual({
      intro: "Original intro",
      bullets: ["Original bullet"],
      tailored: false,
    });
  });

  it("builds unique CV titles from the company and job title", () => {
    expect(buildTailoredCvTitle("Acme", "Frontend Developer", [])).toBe(
      "CV — Acme",
    );
    expect(buildTailoredCvTitle("Acme", "Frontend Developer", ["CV — Acme"])).toBe(
      "CV — Acme — Frontend Developer",
    );
    expect(
      buildTailoredCvTitle("Acme", "Frontend Developer", [
        "CV — Acme",
        "CV — Acme — Frontend Developer",
      ]),
    ).toBe("CV — Acme (2)");
    expect(buildTailoredCvTitle("", "Backend Engineer", [])).toBe(
      "CV — Backend Engineer",
    );
    expect(buildTailoredCvTitle("", "", [])).toBe("CV — Tailored");
  });

  it("keeps only real master skills, in the requested order, and falls back to all", () => {
    const master = [
      { tagId: "t1", category: "Programming", label: "PHP" },
      { tagId: "t2", category: "Frameworks", label: "Laravel" },
      { tagId: "t3", category: "Data", label: "MySQL" },
    ];
    expect(
      selectTailoredSkills(master, ["mysql", "PHP", "Invented", "php"]),
    ).toEqual([
      { tagId: "t3", category: "Data", label: "MySQL", order: 0 },
      { tagId: "t1", category: "Programming", label: "PHP", order: 1 },
    ]);
    expect(selectTailoredSkills(master, ["Invented"])).toHaveLength(3);
    expect(selectTailoredSkills(master, [])).toHaveLength(3);
  });
});

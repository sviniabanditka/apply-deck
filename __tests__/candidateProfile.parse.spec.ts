import {
  extractField,
  extractLanguages,
  parseCandidateProfileMarkdown,
} from "@/lib/candidateProfile/parse";

describe("candidateProfile.parse", () => {
  const markdown = [
    "# Candidate Profile",
    "",
    "## Identity",
    "- **Name:** Jane Doe",
    "- **Location:** Ukraine",
    "- **Phone:** +15555550100",
    "- **Email:** jane@example.com",
    "- **Salary baseline:** 3000+ USD / month",
    "- **City:** Kyiv, Ukraine",
    "- **Constraints:** Remote only. On-site is a hard deal-breaker.",
    "",
    "### Languages",
    "",
    "| Language | Level | Notes |",
    "|----------|-------|-------|",
    "| Ukrainian | C1 | |",
    "| English | B2 | Working proficiency |",
    "",
    "## Education",
  ].join("\n");

  it("extracts a labelled field", () => {
    expect(extractField(markdown, "Name")).toBe("Jane Doe");
    expect(extractField(markdown, "Email")).toBe("jane@example.com");
    expect(extractField(markdown, "Missing")).toBe("");
  });

  it("extracts languages from the markdown table only", () => {
    expect(extractLanguages(markdown)).toEqual([
      { language: "Ukrainian", level: "C1" },
      { language: "English", level: "B2" },
    ]);
    expect(extractLanguages("no table here")).toEqual([]);
  });

  it("parses identity and preferences from the profile markdown", () => {
    const parsed = parseCandidateProfileMarkdown({ profileMarkdown: markdown });

    expect(parsed.fullName).toBe("Jane Doe");
    expect(parsed.email).toBe("jane@example.com");
    expect(parsed.phone).toBe("+15555550100");
    // City wins over the broader Location line.
    expect(parsed.location).toBe("Kyiv, Ukraine");
    expect(parsed.preferences.salaryBaseline).toBe("3000+ USD / month");
    expect(parsed.preferences.languages).toHaveLength(2);
    expect(parsed.preferences.dealBreakers).toEqual([
      "Remote only. On-site is a hard deal-breaker.",
    ]);
  });
});

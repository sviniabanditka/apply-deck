import {
  decodeHeaderValue,
  scoreEmailForJob,
  summarizeRawEmail,
} from "@/lib/email/parse";

const raw = [
  "From: Acme Recruiting <jobs@acme.example>",
  "Subject: =?utf-8?Q?Your_technical_interview?= =?utf-8?B?4oCT?= Acme",
  "Date: Tue, 01 Dec 2026 10:00:00 +0200",
  "Content-Type: multipart/alternative; boundary=\"BOUND\"",
  "",
  "--BOUND",
  "Content-Type: text/plain; charset=utf-8",
  "Content-Transfer-Encoding: base64",
  "",
  Buffer.from("We would like to invite you to a technical interview.").toString("base64"),
  "--BOUND",
  "Content-Type: text/html",
  "",
  "<p>html version</p>",
  "--BOUND--",
].join("\r\n");

describe("email.parse", () => {
  it("decodes encoded-word headers", () => {
    expect(decodeHeaderValue("=?utf-8?Q?Your_technical_interview?= Acme")).toBe(
      "Your technical interview Acme",
    );
  });

  it("summarizes a multipart message with its plain part", () => {
    const summary = summarizeRawEmail(raw);
    expect(summary.from).toContain("jobs@acme.example");
    expect(summary.subject).toContain("technical interview");
    expect(summary.text).toContain("invite you to a technical interview");
    expect(summary.text).not.toContain("html version");
  });

  it("scores an email for a job by company and title tokens", () => {
    const email = summarizeRawEmail(raw);
    expect(
      scoreEmailForJob(email, { company: "Acme", title: "Backend Engineer" }),
    ).toBeGreaterThanOrEqual(2);
    expect(
      scoreEmailForJob(email, { company: "Globex", title: "Designer" }),
    ).toBe(0);
  });
});

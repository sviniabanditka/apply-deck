import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import type { CandidateProfileData } from "@/models/candidateProfile.model";
import type {
  CoverLetterDraft,
  CvDraft,
  DocumentDraft,
} from "@/models/document.model";

const styles = StyleSheet.create({
  page: {
    paddingTop: 40,
    paddingBottom: 40,
    paddingHorizontal: 44,
    fontSize: 9.5,
    fontFamily: "Helvetica",
    color: "#111827",
    lineHeight: 1.35,
  },
  name: { fontSize: 20, fontFamily: "Helvetica-Bold", marginBottom: 2 },
  contact: { fontSize: 8.5, color: "#4b5563", marginBottom: 10 },
  headline: { fontSize: 11, marginBottom: 8 },
  sectionTitle: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginTop: 10,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: "#d1d5db",
    paddingBottom: 2,
  },
  entry: { marginBottom: 6 },
  entryTitle: { fontFamily: "Helvetica-Bold", fontSize: 9.5 },
  entryMeta: { fontSize: 8.5, color: "#4b5563", marginBottom: 2 },
  bullet: { marginBottom: 1.5 },
  paragraph: { marginBottom: 8, textAlign: "justify" },
  greeting: { marginBottom: 8 },
  closing: { marginTop: 10 },
});

const contactLine = (profile: CandidateProfileData | null): string =>
  [profile?.email, profile?.phone, profile?.location]
    .filter((value): value is string => Boolean(value))
    .join("  ·  ");

const CvPdf = ({
  draft,
  profile,
}: {
  draft: CvDraft;
  profile: CandidateProfileData | null;
}) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <Text style={styles.name}>{profile?.fullName || "Candidate"}</Text>
      {contactLine(profile) ? (
        <Text style={styles.contact}>{contactLine(profile)}</Text>
      ) : null}
      <Text style={styles.headline}>{draft.headline}</Text>

      {draft.summary ? (
        <>
          <Text style={styles.sectionTitle}>Summary</Text>
          <Text>{draft.summary}</Text>
        </>
      ) : null}

      {draft.experience.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Experience</Text>
          {draft.experience.map((entry, index) => (
            <View key={index} style={styles.entry}>
              <Text style={styles.entryTitle}>
                {entry.title}
                {entry.company ? ` · ${entry.company}` : ""}
              </Text>
              {entry.period ? (
                <Text style={styles.entryMeta}>{entry.period}</Text>
              ) : null}
              {entry.bullets.map((bullet, bulletIndex) => (
                <Text key={bulletIndex} style={styles.bullet}>
                  • {bullet}
                </Text>
              ))}
            </View>
          ))}
        </>
      ) : null}

      {draft.skills.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Skills</Text>
          <Text>{draft.skills.join(" · ")}</Text>
        </>
      ) : null}

      {draft.education && draft.education.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Education</Text>
          {draft.education.map((line, index) => (
            <Text key={index}>{line}</Text>
          ))}
        </>
      ) : null}
    </Page>
  </Document>
);

const CoverLetterPdf = ({
  draft,
  profile,
}: {
  draft: CoverLetterDraft;
  profile: CandidateProfileData | null;
}) => (
  <Document>
    <Page size="A4" style={styles.page}>
      <Text style={styles.name}>{profile?.fullName || "Candidate"}</Text>
      {contactLine(profile) ? (
        <Text style={styles.contact}>{contactLine(profile)}</Text>
      ) : null}
      <Text style={styles.greeting}>{draft.greeting}</Text>
      {draft.paragraphs.map((paragraph, index) => (
        <Text key={index} style={styles.paragraph}>
          {paragraph}
        </Text>
      ))}
      <Text style={styles.closing}>{draft.closing}</Text>
    </Page>
  </Document>
);

// Server-side render to a PDF buffer. Works without any external toolchain.
export async function renderDocumentPdf(
  draft: DocumentDraft,
  profile: CandidateProfileData | null,
): Promise<Buffer> {
  const element =
    draft.kind === "cv" ? (
      <CvPdf draft={draft} profile={profile} />
    ) : (
      <CoverLetterPdf draft={draft} profile={profile} />
    );
  return renderToBuffer(element);
}

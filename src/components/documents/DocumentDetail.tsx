"use client";
import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  deleteApplicationDocument,
  getApplicationDocument,
} from "@/actions/document.actions";
import {
  ApplicationDocumentData,
  CvDraft,
  CoverLetterDraft,
} from "@/models/document.model";
import { toastError, toastSuccess } from "@/lib/toast";
import { Button } from "../ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import Loading from "../Loading";

const DraftPreview = ({ document }: { document: ApplicationDocumentData }) => {
  const source = document.source;
  if (source.kind === "cv") {
    const draft = source as CvDraft;
    return (
      <div className="space-y-3 text-sm">
        <p className="font-medium">{draft.headline}</p>
        <p>{draft.summary}</p>
        {draft.experience.map((entry, index) => (
          <div key={index}>
            <p className="font-medium">
              {entry.title}
              {entry.company ? ` · ${entry.company}` : ""}
            </p>
            {entry.period && (
              <p className="text-xs text-muted-foreground">{entry.period}</p>
            )}
            <ul className="list-disc pl-5">
              {entry.bullets.map((bullet, bulletIndex) => (
                <li key={bulletIndex}>{bullet}</li>
              ))}
            </ul>
          </div>
        ))}
        <p>
          <span className="text-muted-foreground">Skills: </span>
          {draft.skills.join(" · ")}
        </p>
      </div>
    );
  }

  const draft = source as CoverLetterDraft;
  return (
    <div className="space-y-3 text-sm">
      <p>{draft.greeting}</p>
      {draft.paragraphs.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
      <p>{draft.closing}</p>
    </div>
  );
};

const DocumentDetail = ({ documentId }: { documentId: string }) => {
  const router = useRouter();
  const [document, setDocument] = useState<ApplicationDocumentData | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [isDeleting, startDeleting] = useTransition();

  useEffect(() => {
    let cancelled = false;
    getApplicationDocument(documentId)
      .then((result) => {
        if (cancelled) return;
        if (result.success && result.data) setDocument(result.data);
        else if (!result.success) toastError(result.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [documentId]);

  const onDelete = () => {
    startDeleting(async () => {
      const result = await deleteApplicationDocument(documentId);
      if (result.success) {
        toastSuccess("Document deleted.");
        router.push("/dashboard/documents");
      } else {
        toastError(result.message);
      }
    });
  };

  if (loading) return <Loading />;
  if (!document) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          This document could not be loaded.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{document.title}</CardTitle>
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              v{document.version}
            </span>
            {document.pdfPath && (
              <Button variant="outline" asChild>
                <a
                  href={`/api/documents/${document.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open PDF
                </a>
              </Button>
            )}
            <Button variant="outline" asChild>
              <Link href="/dashboard/documents">Back</Link>
            </Button>
            <Button
              variant="destructive"
              onClick={onDelete}
              disabled={isDeleting}
            >
              {isDeleting ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Draft</CardTitle>
          </CardHeader>
          <CardContent>
            <DraftPreview document={document} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>ATS coverage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {document.atsData ? (
              <>
                <p className="text-2xl font-bold">
                  {document.atsData.score}%
                </p>
                <p className="text-muted-foreground">
                  {document.atsData.matched.length} of{" "}
                  {document.atsData.postingTerms} posting terms present
                </p>
                <div>
                  <p className="font-medium">Missing</p>
                  <p className="text-muted-foreground">
                    {document.atsData.missing.join(", ") || "None"}
                  </p>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">
                No ATS report for this document.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default DocumentDetail;

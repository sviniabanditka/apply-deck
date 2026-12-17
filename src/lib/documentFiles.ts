import fs from "fs/promises";
import path from "path";
import { APP_CONSTANTS } from "@/lib/constants";
import { log } from "@/lib/telemetry";

// Rendered document PDFs live next to uploads, one folder per user.
// A function, not a constant: tests override UPLOADS_DIR at runtime.
export function documentsDir(): string {
  return path.resolve(APP_CONSTANTS.UPLOADS_DIR, "files", "documents");
}

const safeSegment = (value: string): string =>
  value.replace(/[^a-zA-Z0-9-]/g, "");

export function isDocumentFilePath(filePath: string): boolean {
  return path.resolve(filePath).startsWith(documentsDir() + path.sep);
}

export async function saveDocumentPdf(
  userId: string,
  documentId: string,
  bytes: Uint8Array,
): Promise<string> {
  const dir = path.join(documentsDir(), safeSegment(userId));
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, `${safeSegment(documentId)}.pdf`);
  await fs.writeFile(filePath, bytes);
  return filePath;
}

export async function readDocumentPdf(filePath: string): Promise<Buffer> {
  if (!isDocumentFilePath(filePath)) {
    throw new Error("Refusing to read a file outside the documents directory");
  }
  return fs.readFile(filePath);
}

// Never throws: callers run it after a commit that must not be undone.
export async function removeDocumentFile(filePath: string): Promise<void> {
  if (!isDocumentFilePath(filePath)) {
    log.warn("[Documents] Skipped unlinking a path outside documents", {
      "file.path": filePath,
    });
    return;
  }
  await fs.unlink(filePath).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return;
    log.warn("[Documents] Could not remove file", {
      "file.path": filePath,
      error: String(error),
    });
  });
}

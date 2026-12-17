import { NextResponse } from "next/server";
import { getCurrentUser } from "@/utils/user.utils";
import { transcribeSegment } from "@/lib/copilot/stt";
import { getSttConfig } from "@/lib/copilot/settings";
import { log } from "@/lib/telemetry";

// Transcribes one ~2s audio segment captured in the browser. Client sends the
// WAV as multipart "audio"; the configured STT provider (local whisper-server,
// OpenAI, or Deepgram) does the rest.
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    log.warn("[Copilot] Transcribe rejected: unauthorized");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const form = await request.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof File)) {
    log.warn("[Copilot] Transcribe rejected: no audio segment");
    return NextResponse.json({ error: "No audio segment" }, { status: 400 });
  }

  try {
    const config = await getSttConfig(user.id);
    const text = await transcribeSegment(user.id, audio, {
      language: config.language,
    });
    return NextResponse.json({ text });
  } catch (error) {
    log.error("[Copilot] Transcription failed", { error: String(error) });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Transcription failed" },
      { status: 502 },
    );
  }
}

import { auth } from "@/auth";
import { NextResponse } from "next/server";
import { getAgentRuntime } from "@/lib/agent/runtime";
import { log } from "@/lib/telemetry";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const runtime = await getAgentRuntime(session.user.id, "opencode");
    const models = await runtime.listModels();
    return NextResponse.json({
      data: models.map((model) => ({ id: model.id, name: model.name })),
    });
  } catch (error) {
    log.warn("OpenCode models unreachable", { error: String(error) });
    return NextResponse.json(
      {
        error:
          "Cannot reach the OpenCode server. Check its URL in AI Settings (opencode service status shows the port).",
      },
      { status: 502 },
    );
  }
}

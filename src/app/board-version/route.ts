import { NextResponse } from "next/server";
import { getClientBuildId } from "@/lib/server-board";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    { buildId: getClientBuildId() },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
      },
    }
  );
}

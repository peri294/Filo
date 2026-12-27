import { NextResponse } from "next/server";
import { handle } from "@/lib/http";
import { isAuthorizedCron, runScheduledNotifications } from "@/lib/notifications";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  return handle(() => runScheduledNotifications());
}

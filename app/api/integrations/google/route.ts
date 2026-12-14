import { connectionStatus, disconnect } from "@/lib/server/google";
import { respond } from "@/lib/server/http";

export function GET(request: Request) { return respond(request, connectionStatus); }
export function DELETE(request: Request) {
  return respond(request, async () => { await disconnect(); return connectionStatus(); });
}

import { listProperties } from "@/lib/server/google";
import { respond } from "@/lib/server/http";

export function GET(request: Request) { return respond(request, listProperties); }

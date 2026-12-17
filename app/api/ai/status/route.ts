import { getAiStatus } from "@/lib/server/ai";
import { respond } from "@/lib/server/http";

export function GET(request: Request) {
  return respond(request, () => getAiStatus());
}

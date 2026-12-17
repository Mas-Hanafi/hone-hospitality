import { listBingSites } from "@/lib/server/bing";
import { respond } from "@/lib/server/http";

export function GET(request: Request) {
  return respond(request, () => listBingSites());
}

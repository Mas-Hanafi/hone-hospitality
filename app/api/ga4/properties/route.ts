import { listGa4Properties } from "@/lib/server/ga4";
import { respond } from "@/lib/server/http";

export function GET(request: Request) {
  return respond(request, () => listGa4Properties());
}

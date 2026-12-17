import { beginGoogle } from "@/lib/server/http";

export function GET(request: Request) {
  return beginGoogle(request, "connect_ga4");
}

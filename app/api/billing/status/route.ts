import { getDokuBaseUrl, HONE_SEO_PLANS, isDokuConfigured, type PlanTier } from "@/lib/doku";
import { respond } from "@/lib/server/http";
import { checkNeonHealth } from "@/lib/server/neon";
import { resolveTenantContext } from "@/lib/server/tenant";

export async function GET(request: Request) {
  return respond(request, async () => {
    const neon = await checkNeonHealth();
    const dokuConfigured = isDokuConfigured();
    const dokuEnv = process.env.DOKU_ENV?.toLowerCase() === "production" ? "production" : "sandbox";
    const tenant = neon.connected ? await resolveTenantContext(request).catch(() => null) : null;
    const activeTier: PlanTier = tenant?.activeOrg?.seoTier ?? "free";

    return {
      activeTier,
      activePlan: HONE_SEO_PLANS[activeTier],
      organizationId: tenant?.activeOrg?.id ?? null,
      organizationName: tenant?.activeOrg?.name ?? null,
      plans: Object.values(HONE_SEO_PLANS),
      neon,
      doku: {
        configured: dokuConfigured,
        env: dokuEnv,
        host: getDokuBaseUrl(dokuEnv),
        webhookPath: "/api/billing/doku/webhook",
      },
    };
  });
}

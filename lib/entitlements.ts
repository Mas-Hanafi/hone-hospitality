import { HONE_SEO_PLANS, type PlanTier } from "./doku.ts";

export type EntitlementCheck = {
  allowed: boolean;
  tier: PlanTier;
  limit: number;
  used: number;
  remaining: number;
  reasonEn?: string;
  reasonId?: string;
};

export function getPlanLimits(tier: PlanTier = "free") {
  return (HONE_SEO_PLANS[tier] ?? HONE_SEO_PLANS.free).limits;
}

export function checkPropertyLimit(tier: PlanTier, currentProperties: number): EntitlementCheck {
  const limit = getPlanLimits(tier).max_properties;
  const remaining = Math.max(0, limit - currentProperties);
  const allowed = currentProperties < limit;
  return {
    allowed,
    tier,
    limit,
    used: currentProperties,
    remaining,
    ...(allowed
      ? {}
      : {
          reasonEn: `Your ${HONE_SEO_PLANS[tier].name} plan allows up to ${limit} property${limit > 1 ? "ies" : ""}. Upgrade via DOKU to add more properties.`,
          reasonId: `Paket ${HONE_SEO_PLANS[tier].name} maksimal ${limit} properti. Upgrade paket via DOKU untuk menambah properti.`,
        }),
  };
}

export function checkAiCreditLimit(tier: PlanTier, usedThisMonth: number): EntitlementCheck {
  const limit = getPlanLimits(tier).max_ai_credits_monthly;
  const remaining = Math.max(0, limit - usedThisMonth);
  const allowed = usedThisMonth < limit;
  return {
    allowed,
    tier,
    limit,
    used: usedThisMonth,
    remaining,
    ...(allowed
      ? {}
      : {
          reasonEn: `Monthly AI credit limit (${limit}) reached on ${HONE_SEO_PLANS[tier].name}. Upgrade to unlock more AI briefs & drafts.`,
          reasonId: `Kuota AI bulanan (${limit}) pada paket ${HONE_SEO_PLANS[tier].name} sudah habis. Upgrade paket untuk kuota lebih besar.`,
        }),
  };
}

export function clampAuditMaxPages(tier: PlanTier, requestedPages: number): number {
  const maxAllowed = getPlanLimits(tier).max_audit_urls;
  const safeRequested = Number.isFinite(requestedPages) && requestedPages > 0 ? Math.floor(requestedPages) : 5;
  return Math.min(safeRequested, maxAllowed);
}

export function formatIdr(amount: number): string {
  if (amount <= 0) return "Rp 0";
  return `Rp ${amount.toLocaleString("id-ID")}`;
}

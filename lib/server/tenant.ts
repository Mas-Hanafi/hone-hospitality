import {
  ensureUserAndOrgs,
  isNeonConfigured,
  listPropertiesForOrg,
  type TenantOrg,
  type TenantProperty,
  type TenantUser,
} from "./neon.ts";

export const ORG_COOKIE = "hone_org";

export type TenantContext = {
  neonConnected: boolean;
  user: TenantUser | null;
  organizations: TenantOrg[];
  activeOrg: TenantOrg | null;
  properties: TenantProperty[];
};

function readCookie(request: Request, name: string): string | undefined {
  return request.headers
    .get("cookie")
    ?.split("; ")
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

export function resolveCurrentEmail(): string {
  return process.env.OWNER_EMAIL?.trim().toLowerCase() || "owner@hone-hospitality.local";
}

export async function resolveTenantContext(request: Request): Promise<TenantContext> {
  if (!isNeonConfigured()) {
    return { neonConnected: false, user: null, organizations: [], activeOrg: null, properties: [] };
  }

  const email = resolveCurrentEmail();
  const { user, organizations } = await ensureUserAndOrgs({ email });
  const requestedOrgId = readCookie(request, ORG_COOKIE);
  const activeOrg = organizations.find((o) => o.id === requestedOrgId) ?? organizations[0] ?? null;
  const properties = activeOrg ? await listPropertiesForOrg(activeOrg.id) : [];

  return {
    neonConnected: true,
    user,
    organizations,
    activeOrg,
    properties,
  };
}

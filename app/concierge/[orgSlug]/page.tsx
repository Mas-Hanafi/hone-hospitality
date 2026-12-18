import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConciergeWidget } from "@/components/concierge-widget";
import { DEMO_ORG_SLUG, DEMO_PROPERTY_NAME } from "@/lib/demo-hospitality";
import { findPublicOrgBySlug } from "@/lib/server/concierge-db";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}): Promise<Metadata> {
  const { orgSlug } = await params;
  if (orgSlug === DEMO_ORG_SLUG) {
    return { title: `${DEMO_PROPERTY_NAME} — H One Concierge AI`, robots: { index: false, follow: false } };
  }
  const org = await findPublicOrgBySlug(orgSlug);
  return {
    title: org ? `${org.name} — H One Concierge AI` : "H One Concierge AI",
    robots: { index: false, follow: false },
  };
}

export default async function PublicConciergePage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  if (orgSlug === DEMO_ORG_SLUG) {
    return <ConciergeWidget orgSlug={DEMO_ORG_SLUG} propertyName={DEMO_PROPERTY_NAME} directBookingUrl="/book/demo" />;
  }
  const org = await findPublicOrgBySlug(orgSlug);
  if (!org) notFound();

  return (
    <ConciergeWidget
      orgSlug={org.slug}
      propertyName={org.name}
      directBookingUrl={org.directBookingUrl}
    />
  );
}

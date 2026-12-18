import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConciergeWidget } from "@/components/concierge-widget";
import { findPublicOrgBySlug } from "@/lib/server/concierge-db";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}): Promise<Metadata> {
  const { orgSlug } = await params;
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

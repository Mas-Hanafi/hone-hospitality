import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicBookingView } from "@/components/public-booking";
import { listBookingUnits } from "@/lib/server/booking-db";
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
    title: org ? `Direct Booking — ${org.name} | H One Hospitality` : "H One Direct Booking",
  };
}

export default async function PublicBookingPage({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}) {
  const { orgSlug } = await params;
  const org = await findPublicOrgBySlug(orgSlug);
  if (!org) notFound();

  const units = await listBookingUnits(org.id, true);
  return <PublicBookingView orgSlug={org.slug} orgName={org.name} units={units} />;
}

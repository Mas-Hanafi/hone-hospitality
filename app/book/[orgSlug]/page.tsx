import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicBookingView } from "@/components/public-booking";
import { DEMO_BOOKING_UNITS, DEMO_ORG_SLUG, DEMO_PROPERTY_NAME } from "@/lib/demo-hospitality";
import { listBookingUnits } from "@/lib/server/booking-db";
import { findPublicOrgBySlug } from "@/lib/server/concierge-db";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ orgSlug: string }>;
}): Promise<Metadata> {
  const { orgSlug } = await params;
  if (orgSlug === DEMO_ORG_SLUG) {
    return { title: `Direct Booking — ${DEMO_PROPERTY_NAME} | H One Hospitality` };
  }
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
  if (orgSlug === DEMO_ORG_SLUG) {
    return <PublicBookingView orgSlug={DEMO_ORG_SLUG} orgName={DEMO_PROPERTY_NAME} units={DEMO_BOOKING_UNITS} />;
  }
  const org = await findPublicOrgBySlug(orgSlug);
  if (!org) notFound();

  const units = await listBookingUnits(org.id, true);
  return <PublicBookingView orgSlug={org.slug} orgName={org.name} units={units} />;
}

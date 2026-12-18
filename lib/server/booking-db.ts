import crypto from "node:crypto";
import {
  BOOKING_PAYMENT_OPTIONS,
  BOOKING_STATUSES,
  BOOKING_UNIT_TYPES,
  buildBookingCode,
  buildDokuBookingCheckoutPayload,
  calculateBookingTotals,
  calculateNights,
  checkUnitAvailability,
  type BookingPaymentOption,
  type BookingStatus,
  type BookingUnit,
  type BookingUnitType,
  type DirectBooking,
} from "../booking.ts";
import {
  computeDokuDigest,
  DOKU_CHECKOUT_PATH,
  generateDokuSignature,
  getDokuBaseUrl,
  isDokuConfigured,
} from "../doku.ts";
import { getNeonSql, isNeonConfigured } from "./neon.ts";

export async function listBookingUnits(organizationId: string, onlyActive = false): Promise<BookingUnit[]> {
  if (!isNeonConfigured()) return [];
  const sql = getNeonSql();
  const rows = onlyActive
    ? await sql`
        SELECT id, organization_id, unit_type::text AS unit_type, name, description, price_idr, capacity, total_inventory, is_active, created_at::text AS created_at
        FROM public.booking_units
        WHERE organization_id = ${organizationId}::uuid AND is_active = true
        ORDER BY price_idr ASC, created_at ASC
      `
    : await sql`
        SELECT id, organization_id, unit_type::text AS unit_type, name, description, price_idr, capacity, total_inventory, is_active, created_at::text AS created_at
        FROM public.booking_units
        WHERE organization_id = ${organizationId}::uuid
        ORDER BY created_at DESC
      `;

  return rows.map((r) => ({
    id: String(r.id),
    organizationId: String(r.organization_id),
    unitType: (r.unit_type as BookingUnitType) || "room",
    name: String(r.name),
    description: String(r.description ?? ""),
    priceIdr: Number(r.price_idr),
    capacity: Number(r.capacity),
    totalInventory: Number(r.total_inventory),
    isActive: Boolean(r.is_active),
    createdAt: r.created_at ? String(r.created_at) : undefined,
  }));
}

export async function createBookingUnit(input: {
  organizationId: string;
  unitType: string;
  name: string;
  description?: string;
  priceIdr: number;
  capacity?: number;
  totalInventory?: number;
}): Promise<BookingUnit> {
  const sql = getNeonSql();
  const unitType = (BOOKING_UNIT_TYPES as readonly string[]).includes(input.unitType) ? input.unitType : "room";
  const rows = await sql`
    INSERT INTO public.booking_units (
      organization_id, unit_type, name, description, price_idr, capacity, total_inventory
    ) VALUES (
      ${input.organizationId}::uuid,
      ${unitType}::public.booking_unit_type,
      ${input.name.trim().slice(0, 140)},
      ${(input.description ?? "").trim().slice(0, 1000)},
      ${Math.max(1, Math.round(input.priceIdr))},
      ${Math.max(1, Math.floor(input.capacity ?? 2))},
      ${Math.max(1, Math.floor(input.totalInventory ?? 1))}
    )
    RETURNING id, organization_id, unit_type::text AS unit_type, name, description, price_idr, capacity, total_inventory, is_active, created_at::text AS created_at
  `;
  const r = rows[0];
  return {
    id: String(r.id),
    organizationId: String(r.organization_id),
    unitType: r.unit_type as BookingUnitType,
    name: String(r.name),
    description: String(r.description ?? ""),
    priceIdr: Number(r.price_idr),
    capacity: Number(r.capacity),
    totalInventory: Number(r.total_inventory),
    isActive: Boolean(r.is_active),
    createdAt: r.created_at ? String(r.created_at) : undefined,
  };
}

export async function deleteBookingUnit(organizationId: string, id: string): Promise<void> {
  const sql = getNeonSql();
  await sql`
    DELETE FROM public.booking_units
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
  `;
}

export async function listBookings(organizationId: string): Promise<DirectBooking[]> {
  if (!isNeonConfigured()) return [];
  const sql = getNeonSql();
  const rows = await sql`
    SELECT
      b.id, b.organization_id, b.unit_id, u.name AS unit_name, b.booking_code,
      b.guest_name, b.guest_email, b.guest_whatsapp,
      b.check_in_date::text AS check_in_date, b.check_out_date::text AS check_out_date,
      b.nights, b.guests_count, b.payment_option::text AS payment_option,
      b.total_amount_idr, b.payable_amount_idr, b.doku_invoice_number, b.doku_payment_url,
      b.status::text AS status, b.notes, b.created_at::text AS created_at
    FROM public.bookings b
    JOIN public.booking_units u ON u.id = b.unit_id
    WHERE b.organization_id = ${organizationId}::uuid
    ORDER BY b.created_at DESC
    LIMIT 100
  `;

  return rows.map((r) => ({
    id: String(r.id),
    organizationId: String(r.organization_id),
    unitId: String(r.unit_id),
    unitName: String(r.unit_name),
    bookingCode: String(r.booking_code),
    guestName: String(r.guest_name),
    guestEmail: String(r.guest_email),
    guestWhatsapp: String(r.guest_whatsapp),
    checkInDate: String(r.check_in_date),
    checkOutDate: String(r.check_out_date),
    nights: Number(r.nights),
    guestsCount: Number(r.guests_count),
    paymentOption: (r.payment_option as BookingPaymentOption) || "full",
    totalAmountIdr: Number(r.total_amount_idr),
    payableAmountIdr: Number(r.payable_amount_idr),
    dokuInvoiceNumber: r.doku_invoice_number ? String(r.doku_invoice_number) : null,
    dokuPaymentUrl: r.doku_payment_url ? String(r.doku_payment_url) : null,
    status: (r.status as BookingStatus) || "pending",
    notes: r.notes ? String(r.notes) : null,
    createdAt: String(r.created_at),
  }));
}

async function createDokuLinkForBooking(params: {
  bookingCode: string;
  unitName: string;
  nights: number;
  paymentOption: BookingPaymentOption;
  payableAmountIdr: number;
  guestName: string;
  guestEmail: string;
  callbackUrl: string;
}): Promise<string | null> {
  if (!isDokuConfigured()) return null;
  const clientId = process.env.DOKU_CLIENT_ID!.trim();
  const secretKey = process.env.DOKU_SECRET_KEY!.trim();
  const requestId = crypto.randomUUID();
  const requestTimestamp = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const payload = buildDokuBookingCheckoutPayload(params);
  const rawBody = JSON.stringify(payload);
  const signature = generateDokuSignature({
    clientId,
    requestId,
    requestTimestamp,
    requestTarget: DOKU_CHECKOUT_PATH,
    digest: computeDokuDigest(rawBody),
    secretKey,
  });

  const res = await fetch(`${getDokuBaseUrl()}${DOKU_CHECKOUT_PATH}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Client-Id": clientId,
      "Request-Id": requestId,
      "Request-Timestamp": requestTimestamp,
      Signature: signature,
    },
    body: rawBody,
  });

  const json = (await res.json().catch(() => null)) as { response?: { payment?: { url?: string } } } | null;
  return res.ok ? (json?.response?.payment?.url ?? null) : null;
}

export async function createDirectBooking(input: {
  organizationId: string;
  unitId: string;
  guestName: string;
  guestEmail: string;
  guestWhatsapp: string;
  checkInDate: string;
  checkOutDate: string;
  guestsCount?: number;
  paymentOption?: string;
  notes?: string;
  callbackUrl: string;
}): Promise<{ booking?: DirectBooking; error?: string }> {
  const sql = getNeonSql();
  const unitRows = await sql`
    SELECT id, name, price_idr, total_inventory, is_active
    FROM public.booking_units
    WHERE id = ${input.unitId}::uuid AND organization_id = ${input.organizationId}::uuid
    LIMIT 1
  `;
  if (!unitRows.length) return { error: "Unit/paket tidak ditemukan." };
  const unit = unitRows[0] as { id: string; name: string; price_idr: number; total_inventory: number; is_active: boolean };
  if (!unit.is_active) return { error: "Unit ini sedang tidak aktif." };

  const overlapRows = await sql`
    SELECT count(*)::int AS cnt
    FROM public.bookings
    WHERE unit_id = ${unit.id}::uuid
      AND status <> 'cancelled'
      AND check_in_date < ${input.checkOutDate}::date
      AND check_out_date > ${input.checkInDate}::date
  `;
  const overlapping = Number(overlapRows[0]?.cnt ?? 0);
  const avail = checkUnitAvailability(Number(unit.total_inventory), overlapping);
  if (!avail.available) {
    return { error: `Maaf, ${unit.name} sudah penuh pada tanggal ${input.checkInDate} s/d ${input.checkOutDate}.` };
  }

  const nights = calculateNights(input.checkInDate, input.checkOutDate);
  const paymentOption: BookingPaymentOption =
    input.paymentOption && (BOOKING_PAYMENT_OPTIONS as readonly string[]).includes(input.paymentOption)
      ? (input.paymentOption as BookingPaymentOption)
      : "full";
  const totals = calculateBookingTotals({
    unitPriceIdr: Number(unit.price_idr),
    nights,
    paymentOption,
  });

  const bookingCode = buildBookingCode();
  const dokuPaymentUrl = await createDokuLinkForBooking({
    bookingCode,
    unitName: unit.name,
    nights,
    paymentOption,
    payableAmountIdr: totals.payableAmountIdr,
    guestName: input.guestName,
    guestEmail: input.guestEmail,
    callbackUrl: input.callbackUrl,
  });

  const rows = await sql`
    INSERT INTO public.bookings (
      organization_id, unit_id, booking_code, guest_name, guest_email, guest_whatsapp,
      check_in_date, check_out_date, nights, guests_count, payment_option,
      total_amount_idr, payable_amount_idr, doku_invoice_number, doku_payment_url, notes
    ) VALUES (
      ${input.organizationId}::uuid,
      ${unit.id}::uuid,
      ${bookingCode},
      ${input.guestName.trim().slice(0, 140)},
      ${input.guestEmail.trim().slice(0, 160)},
      ${input.guestWhatsapp.trim().slice(0, 40)},
      ${input.checkInDate}::date,
      ${input.checkOutDate}::date,
      ${nights},
      ${Math.max(1, Math.floor(input.guestsCount ?? 2))},
      ${paymentOption}::public.booking_payment_option,
      ${totals.totalAmountIdr},
      ${totals.payableAmountIdr},
      ${bookingCode},
      ${dokuPaymentUrl},
      ${input.notes?.trim().slice(0, 500) || null}
    )
    RETURNING
      id, organization_id, unit_id, booking_code, guest_name, guest_email, guest_whatsapp,
      check_in_date::text AS check_in_date, check_out_date::text AS check_out_date,
      nights, guests_count, payment_option::text AS payment_option,
      total_amount_idr, payable_amount_idr, doku_invoice_number, doku_payment_url,
      status::text AS status, notes, created_at::text AS created_at
  `;
  const r = rows[0];
  return {
    booking: {
      id: String(r.id),
      organizationId: String(r.organization_id),
      unitId: String(r.unit_id),
      unitName: unit.name,
      bookingCode: String(r.booking_code),
      guestName: String(r.guest_name),
      guestEmail: String(r.guest_email),
      guestWhatsapp: String(r.guest_whatsapp),
      checkInDate: String(r.check_in_date),
      checkOutDate: String(r.check_out_date),
      nights: Number(r.nights),
      guestsCount: Number(r.guests_count),
      paymentOption: r.payment_option as BookingPaymentOption,
      totalAmountIdr: Number(r.total_amount_idr),
      payableAmountIdr: Number(r.payable_amount_idr),
      dokuInvoiceNumber: r.doku_invoice_number ? String(r.doku_invoice_number) : null,
      dokuPaymentUrl: r.doku_payment_url ? String(r.doku_payment_url) : null,
      status: r.status as BookingStatus,
      notes: r.notes ? String(r.notes) : null,
      createdAt: String(r.created_at),
    },
  };
}

export async function updateBookingStatus(organizationId: string, id: string, status: string): Promise<void> {
  if (!(BOOKING_STATUSES as readonly string[]).includes(status)) return;
  const sql = getNeonSql();
  await sql`
    UPDATE public.bookings
    SET status = ${status}::public.booking_status
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
  `;
}

export async function confirmBookingByInvoice(invoiceNumber: string): Promise<boolean> {
  if (!isNeonConfigured()) return false;
  const sql = getNeonSql();
  const rows = await sql`
    UPDATE public.bookings
    SET status = 'confirmed'
    WHERE doku_invoice_number = ${invoiceNumber} AND status = 'pending'
    RETURNING id
  `;
  return rows.length > 0;
}

export const BOOKING_UNIT_TYPES = [
  "room",
  "villa",
  "glamping",
  "spa",
  "dining",
  "mice",
  "wedding",
  "package",
] as const;
export type BookingUnitType = (typeof BOOKING_UNIT_TYPES)[number];

export const BOOKING_PAYMENT_OPTIONS = ["full", "dp_30"] as const;
export type BookingPaymentOption = (typeof BOOKING_PAYMENT_OPTIONS)[number];

export const BOOKING_STATUSES = ["pending", "confirmed", "checked_in", "completed", "cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export type BookingUnit = {
  id: string;
  organizationId: string;
  unitType: BookingUnitType;
  name: string;
  description: string;
  priceIdr: number;
  capacity: number;
  totalInventory: number;
  isActive: boolean;
  createdAt?: string;
};

export type DirectBooking = {
  id: string;
  organizationId: string;
  unitId: string;
  unitName?: string;
  bookingCode: string;
  guestName: string;
  guestEmail: string;
  guestWhatsapp: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  guestsCount: number;
  paymentOption: BookingPaymentOption;
  totalAmountIdr: number;
  payableAmountIdr: number;
  dokuInvoiceNumber?: string | null;
  dokuPaymentUrl?: string | null;
  status: BookingStatus;
  notes?: string | null;
  createdAt: string;
};

export const ESTIMATED_OTA_COMMISSION_RATE = 0.18;

export function calculateNights(checkIn: string, checkOut: string): number {
  const start = new Date(`${checkIn}T00:00:00Z`).getTime();
  const end = new Date(`${checkOut}T00:00:00Z`).getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return 1;
  return Math.max(1, Math.round((end - start) / (24 * 60 * 60 * 1000)));
}

export function calculateBookingTotals(params: {
  unitPriceIdr: number;
  nights: number;
  paymentOption: BookingPaymentOption;
}): {
  totalAmountIdr: number;
  payableAmountIdr: number;
  estimatedOtaSavedIdr: number;
} {
  const safePrice = Math.max(0, Math.round(params.unitPriceIdr));
  const safeNights = Math.max(1, Math.floor(params.nights));
  const totalAmountIdr = safePrice * safeNights;
  const payableAmountIdr =
    params.paymentOption === "dp_30" ? Math.round(totalAmountIdr * 0.3) : totalAmountIdr;
  const estimatedOtaSavedIdr = Math.round(totalAmountIdr * ESTIMATED_OTA_COMMISSION_RATE);

  return { totalAmountIdr, payableAmountIdr, estimatedOtaSavedIdr };
}

export function checkUnitAvailability(totalInventory: number, overlappingBookedCount: number): {
  available: boolean;
  remainingUnits: number;
} {
  const remainingUnits = Math.max(0, totalInventory - overlappingBookedCount);
  return { available: remainingUnits > 0, remainingUnits };
}

export function buildBookingCode(now = new Date()): string {
  const stamp = now.toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `HONE-BK-${stamp}-${rand}`;
}

function sanitizeDokuText(text: string): string {
  return text.replace(/[^a-zA-Z0-9 .\-/+,=_:'@%()]/g, " ").replace(/\s+/g, " ").trim();
}

export function buildDokuBookingCheckoutPayload(input: {
  bookingCode: string;
  unitName: string;
  nights: number;
  paymentOption: BookingPaymentOption;
  payableAmountIdr: number;
  guestName: string;
  guestEmail: string;
  callbackUrl: string;
}) {
  const label = sanitizeDokuText(
    `${input.unitName} (${input.nights} malam - ${input.paymentOption === "dp_30" ? "DP 30%" : "Lunas"})`
  ).slice(0, 120);

  return {
    order: {
      amount: input.payableAmountIdr,
      invoice_number: input.bookingCode,
      currency: "IDR",
      callback_url: input.callbackUrl.split("#")[0].split("?")[0],
      line_items: [
        {
          name: label || "Direct Booking H One",
          price: input.payableAmountIdr,
          quantity: 1,
        },
      ],
    },
    payment: {
      payment_due_date: 120,
    },
    customer: {
      name: sanitizeDokuText(input.guestName) || "Tamu H One",
      email: input.guestEmail.trim(),
    },
  };
}

export function buildPublicBookingUrl(baseUrl: string, orgSlug: string): string {
  return `${baseUrl.replace(/\/$/, "")}/book/${orgSlug}`;
}

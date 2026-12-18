-- H One Hospitality SaaS — Phase 3: H One Direct Booking
-- Adds multi-tenant booking unit catalog and direct reservations with strict RLS.

do $$ begin
  create type public.booking_unit_type as enum ('room', 'villa', 'glamping', 'spa', 'dining', 'mice', 'wedding', 'package');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.booking_payment_option as enum ('full', 'dp_30');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.booking_status as enum ('pending', 'confirmed', 'checked_in', 'completed', 'cancelled');
exception when duplicate_object then null; end $$;

-- 1. Booking Units / Packages Catalog
create table if not exists public.booking_units (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  unit_type public.booking_unit_type not null default 'room',
  name text not null check (length(trim(name)) between 1 and 140),
  description text not null default '',
  price_idr integer not null check (price_idr > 0),
  capacity integer not null default 2 check (capacity > 0),
  total_inventory integer not null default 1 check (total_inventory > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists booking_units_org_idx
  on public.booking_units(organization_id, is_active, unit_type);

drop trigger if exists booking_units_set_updated_at on public.booking_units;
create trigger booking_units_set_updated_at
  before update on public.booking_units
  for each row execute function public.set_updated_at();

-- 2. Direct Reservations
create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  unit_id uuid not null references public.booking_units(id) on delete restrict,
  booking_code text not null unique,
  guest_name text not null check (length(trim(guest_name)) between 1 and 140),
  guest_email text not null check (length(trim(guest_email)) between 3 and 160),
  guest_whatsapp text not null check (length(trim(guest_whatsapp)) between 5 and 40),
  check_in_date date not null,
  check_out_date date not null,
  nights integer not null default 1 check (nights >= 1),
  guests_count integer not null default 2 check (guests_count >= 1),
  payment_option public.booking_payment_option not null default 'full',
  total_amount_idr integer not null check (total_amount_idr > 0),
  payable_amount_idr integer not null check (payable_amount_idr > 0),
  doku_invoice_number text unique,
  doku_payment_url text,
  status public.booking_status not null default 'pending',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (check_out_date >= check_in_date)
);

create index if not exists bookings_org_dates_idx
  on public.bookings(organization_id, check_in_date, check_out_date, status);

drop trigger if exists bookings_set_updated_at on public.bookings;
create trigger bookings_set_updated_at
  before update on public.bookings
  for each row execute function public.set_updated_at();

-- Row-Level Security (RLS)
alter table public.booking_units enable row level security;
alter table public.bookings enable row level security;

drop policy if exists "booking_units_all_member" on public.booking_units;
create policy "booking_units_all_member" on public.booking_units
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "bookings_all_member" on public.bookings;
create policy "bookings_all_member" on public.bookings
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

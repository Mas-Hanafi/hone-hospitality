-- H One Hospitality SaaS — Neon Serverless Postgres Schema (v1)
-- Standard PostgreSQL 16+ (zero Supabase auth.users / auth.uid() dependency).
-- Designed for 1 shared Neon project powering all 5 H One SaaS products:
--   1. H One SEO (Hospitality Edition)
--   2. H One Concierge AI
--   3. H One Direct Booking
--   4. H One Guest CRM
--   5. H One Campaigns
--
-- Multi-tenant RLS uses session variable: SET LOCAL app.current_user_id = '<uuid>';

create extension if not exists pgcrypto;

do $$ begin
  create type public.org_role as enum ('owner', 'admin', 'marketing', 'staff');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.hone_product as enum ('seo', 'concierge', 'booking', 'crm', 'campaigns');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.plan_tier as enum ('free', 'starter', 'pro', 'group');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.subscription_status as enum ('trialing', 'active', 'past_due', 'canceled', 'paused');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.property_type as enum ('hotel', 'resort', 'villa', 'glamping', 'guesthouse', 'restaurant', 'destination_park', 'other');
exception when duplicate_object then null; end $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.current_app_user_id()
returns uuid language sql stable as $$
  select nullif(current_setting('app.current_user_id', true), '')::uuid;
$$;

-- 1. Users (compatible with Google OAuth, Better Auth, or Neon Auth)
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (length(trim(email)) between 3 and 255),
  name text,
  avatar_url text,
  google_sub text unique,
  email_verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists users_set_updated_at on public.users;
create trigger users_set_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

-- 2. Organizations (Hospitality Group / Tenant)
create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  country_code text not null default 'ID',
  currency_code text not null default 'IDR',
  created_by uuid not null references public.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists organizations_set_updated_at on public.organizations;
create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- 3. Organization Members (RBAC)
create table if not exists public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role public.org_role not null default 'staff',
  invited_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);

create index if not exists organization_members_user_idx on public.organization_members(user_id);

drop trigger if exists organization_members_set_updated_at on public.organization_members;
create trigger organization_members_set_updated_at
  before update on public.organization_members
  for each row execute function public.set_updated_at();

create or replace function public.is_org_member(p_org_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org_id
      and m.user_id = public.current_app_user_id()
  );
$$;

create or replace function public.is_org_admin(p_org_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org_id
      and m.user_id = public.current_app_user_id()
      and m.role in ('owner', 'admin')
  );
$$;

-- 4. Subscriptions & Entitlements (modular per H One product)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  product public.hone_product not null,
  tier public.plan_tier not null default 'free',
  status public.subscription_status not null default 'active',
  billing_provider text default 'doku' check (billing_provider in ('manual', 'doku', 'midtrans', 'xendit', 'stripe', 'lemonsqueezy', 'paddle')),
  external_customer_id text,
  external_subscription_id text,
  current_period_start timestamptz,
  current_period_end timestamptz,
  limits jsonb not null default '{"max_properties": 1, "max_audit_urls": 5, "max_ai_credits_monthly": 5}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, product)
);

drop trigger if exists subscriptions_set_updated_at on public.subscriptions;
create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- 5. Usage Events (AI credits, crawl runs, chatbot messages, broadcasts)
create table if not exists public.usage_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid references public.users(id) on delete set null,
  product public.hone_product not null,
  event_type text not null check (length(trim(event_type)) between 1 and 80),
  quantity integer not null default 1 check (quantity > 0),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists usage_events_org_product_date_idx
  on public.usage_events(organization_id, product, created_at desc);

-- 6. Hospitality Properties (shared across SEO, Concierge, Booking, CRM, Campaigns)
create table if not exists public.properties (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 140),
  domain text,
  property_type public.property_type not null default 'resort',
  city text,
  region text,
  country_code text not null default 'ID',
  street_address text,
  postal_code text,
  phone text,
  whatsapp_number text,
  email text,
  website_url text,
  direct_booking_url text,
  gbp_url text,
  price_range text,
  star_rating numeric(2,1) check (star_rating is null or (star_rating >= 1 and star_rating <= 5)),
  latitude numeric(9,6),
  longitude numeric(9,6),
  checkin_time text default '14:00',
  checkout_time text default '12:00',
  amenities text[] not null default '{}',
  gsc_property text,
  ga4_property_id text,
  bing_site_url text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists properties_org_idx on public.properties(organization_id);

drop trigger if exists properties_set_updated_at on public.properties;
create trigger properties_set_updated_at
  before update on public.properties
  for each row execute function public.set_updated_at();

-- 7. Tenant SEO Workspace State (migrates single-user SQLite workspace to multi-tenant Neon)
create table if not exists public.seo_workspaces (
  organization_id uuid primary key references public.organizations(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  version integer not null default 1 check (version >= 1),
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- 8. Local SEO & Google Business Profile Checklists
create table if not exists public.gbp_checklists (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  item_key text not null check (length(trim(item_key)) between 1 and 80),
  is_completed boolean not null default false,
  notes text,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (property_id, item_key)
);

-- 9. Saved JSON-LD Schema Markup per Property
create table if not exists public.generated_schemas (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid not null references public.properties(id) on delete cascade,
  schema_type text not null check (schema_type in ('Hotel', 'Resort', 'LodgingBusiness', 'FAQPage', 'Event', 'Offer')),
  target_url text,
  json_ld jsonb not null,
  validation_score integer not null default 0 check (validation_score between 0 and 100),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists generated_schemas_property_idx on public.generated_schemas(property_id, schema_type);

-- 10. Payment Transactions (DOKU Checkout & idempotent webhook log)
create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  provider text not null default 'doku' check (provider in ('doku', 'manual', 'stripe', 'lemonsqueezy')),
  invoice_number text not null unique,
  product public.hone_product not null default 'seo',
  target_tier public.plan_tier not null,
  amount_idr integer not null check (amount_idr >= 0),
  currency text not null default 'IDR',
  status text not null default 'pending' check (status in ('pending', 'paid', 'expired', 'failed', 'refunded')),
  payment_url text,
  paid_at timestamptz,
  raw_webhook jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_transactions_org_idx
  on public.payment_transactions(organization_id, created_at desc);

drop trigger if exists payment_transactions_set_updated_at on public.payment_transactions;
create trigger payment_transactions_set_updated_at
  before update on public.payment_transactions
  for each row execute function public.set_updated_at();

drop trigger if exists generated_schemas_set_updated_at on public.generated_schemas;
create trigger generated_schemas_set_updated_at
  before update on public.generated_schemas
  for each row execute function public.set_updated_at();

-- ============================================================================
-- Row-Level Security (RLS) Policies (Neon Postgres native)
-- ============================================================================

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.subscriptions enable row level security;
alter table public.usage_events enable row level security;
alter table public.properties enable row level security;
alter table public.seo_workspaces enable row level security;
alter table public.gbp_checklists enable row level security;
alter table public.generated_schemas enable row level security;
alter table public.payment_transactions enable row level security;

drop policy if exists "org_select_member" on public.organizations;
create policy "org_select_member" on public.organizations
  for select using (public.is_org_member(id));

drop policy if exists "org_insert_user" on public.organizations;
create policy "org_insert_user" on public.organizations
  for insert with check (public.current_app_user_id() = created_by);

drop policy if exists "org_update_admin" on public.organizations;
create policy "org_update_admin" on public.organizations
  for update using (public.is_org_admin(id));

drop policy if exists "org_members_select_member" on public.organization_members;
create policy "org_members_select_member" on public.organization_members
  for select using (public.is_org_member(organization_id));

drop policy if exists "org_members_manage_admin" on public.organization_members;
create policy "org_members_manage_admin" on public.organization_members
  for all using (public.is_org_admin(organization_id));

drop policy if exists "subscriptions_select_member" on public.subscriptions;
create policy "subscriptions_select_member" on public.subscriptions
  for select using (public.is_org_member(organization_id));

drop policy if exists "subscriptions_manage_admin" on public.subscriptions;
create policy "subscriptions_manage_admin" on public.subscriptions
  for all using (public.is_org_admin(organization_id));

drop policy if exists "usage_events_select_member" on public.usage_events;
create policy "usage_events_select_member" on public.usage_events
  for select using (public.is_org_member(organization_id));

drop policy if exists "usage_events_insert_member" on public.usage_events;
create policy "usage_events_insert_member" on public.usage_events
  for insert with check (public.is_org_member(organization_id));

drop policy if exists "properties_all_member" on public.properties;
create policy "properties_all_member" on public.properties
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "seo_workspaces_all_member" on public.seo_workspaces;
create policy "seo_workspaces_all_member" on public.seo_workspaces
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "gbp_checklists_all_member" on public.gbp_checklists;
create policy "gbp_checklists_all_member" on public.gbp_checklists
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "generated_schemas_all_member" on public.generated_schemas;
create policy "generated_schemas_all_member" on public.generated_schemas
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "payment_transactions_select_member" on public.payment_transactions;
create policy "payment_transactions_select_member" on public.payment_transactions
  for select using (public.is_org_member(organization_id));

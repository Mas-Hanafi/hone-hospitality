-- H One Hospitality SaaS — Phase 4 (Guest CRM) & Phase 5 (Campaigns)
-- Adds multi-tenant guest profiles and hospitality marketing campaigns with strict RLS.

do $$ begin
  create type public.guest_source as enum ('direct_booking', 'concierge', 'csv_import', 'manual');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.guest_segment as enum ('vip', 'repeat_guest', 'family', 'corporate_mice', 'wedding', 'leisure');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_template as enum ('pre_arrival', 'post_stay_review', 'low_season_promo', 'win_back', 'custom');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_channel as enum ('whatsapp', 'email');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.campaign_status as enum ('draft', 'scheduled', 'sent');
exception when duplicate_object then null; end $$;

-- 1. Guest CRM Profiles
create table if not exists public.guests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 140),
  email text,
  whatsapp text,
  source public.guest_source not null default 'manual',
  segment public.guest_segment not null default 'leisure',
  tags text[] not null default '{}',
  total_stays integer not null default 0 check (total_stays >= 0),
  total_spend_idr integer not null default 0 check (total_spend_idr >= 0),
  last_stay_date date,
  preferences text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists guests_org_segment_idx
  on public.guests(organization_id, segment, updated_at desc);

create unique index if not exists guests_org_whatsapp_uniq
  on public.guests(organization_id, whatsapp)
  where whatsapp is not null and length(trim(whatsapp)) > 0;

drop trigger if exists guests_set_updated_at on public.guests;
create trigger guests_set_updated_at
  before update on public.guests
  for each row execute function public.set_updated_at();

-- 2. Hospitality Campaigns (WhatsApp & Email)
create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 160),
  template_type public.campaign_template not null default 'low_season_promo',
  channel public.campaign_channel not null default 'whatsapp',
  target_segment text not null default 'all',
  subject text,
  message_body text not null check (length(trim(message_body)) between 1 and 4000),
  scheduled_at timestamptz,
  status public.campaign_status not null default 'draft',
  recipients_count integer not null default 0 check (recipients_count >= 0),
  conversions_count integer not null default 0 check (conversions_count >= 0),
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists campaigns_org_status_idx
  on public.campaigns(organization_id, status, created_at desc);

drop trigger if exists campaigns_set_updated_at on public.campaigns;
create trigger campaigns_set_updated_at
  before update on public.campaigns
  for each row execute function public.set_updated_at();

-- Row-Level Security (RLS)
alter table public.guests enable row level security;
alter table public.campaigns enable row level security;

drop policy if exists "guests_all_member" on public.guests;
create policy "guests_all_member" on public.guests
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "campaigns_all_member" on public.campaigns;
create policy "campaigns_all_member" on public.campaigns
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

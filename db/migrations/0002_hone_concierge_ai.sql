-- H One Hospitality SaaS — Phase 2: H One Concierge AI
-- Adds multi-tenant Knowledge Base and Guest Lead Capture tables with strict RLS.

do $$ begin
  create type public.kb_category as enum ('rates', 'faq', 'facilities', 'promo', 'sop', 'location');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.lead_channel as enum ('web_widget', 'whatsapp', 'simulator');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.lead_status as enum ('new', 'contacted', 'booked', 'closed');
exception when duplicate_object then null; end $$;

-- 1. Concierge Knowledge Base per Organization / Property
create table if not exists public.concierge_kb_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  category public.kb_category not null default 'faq',
  title text not null check (length(trim(title)) between 1 and 160),
  content text not null check (length(trim(content)) between 1 and 4000),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists concierge_kb_org_idx
  on public.concierge_kb_items(organization_id, category, is_active);

drop trigger if exists concierge_kb_items_set_updated_at on public.concierge_kb_items;
create trigger concierge_kb_items_set_updated_at
  before update on public.concierge_kb_items
  for each row execute function public.set_updated_at();

-- 2. Concierge Guest Leads & Handover Inbox
create table if not exists public.concierge_leads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  guest_name text not null default 'Calon Tamu',
  guest_contact text not null check (length(trim(guest_contact)) between 3 and 160),
  check_in_date text,
  guests_count integer check (guests_count is null or guests_count > 0),
  inquiry_summary text not null,
  channel public.lead_channel not null default 'web_widget',
  status public.lead_status not null default 'new',
  needs_handoff boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists concierge_leads_org_idx
  on public.concierge_leads(organization_id, status, created_at desc);

drop trigger if exists concierge_leads_set_updated_at on public.concierge_leads;
create trigger concierge_leads_set_updated_at
  before update on public.concierge_leads
  for each row execute function public.set_updated_at();

-- Row-Level Security (RLS)
alter table public.concierge_kb_items enable row level security;
alter table public.concierge_leads enable row level security;

drop policy if exists "concierge_kb_all_member" on public.concierge_kb_items;
create policy "concierge_kb_all_member" on public.concierge_kb_items
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop policy if exists "concierge_leads_all_member" on public.concierge_leads;
create policy "concierge_leads_all_member" on public.concierge_leads
  for all using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

-- Personal AI SEO Studio - initial Supabase schema
-- Apply only when beginning Phase 1. The local MVP does not require Supabase.
-- All user-facing tables are protected by RLS. Never store OAuth secrets in plaintext here.

create extension if not exists pgcrypto;

create type public.keyword_intent as enum ('informational', 'commercial', 'transactional', 'navigational', 'unknown');
create type public.editorial_priority as enum ('high', 'medium', 'low');
create type public.article_status as enum ('idea', 'research', 'draft', 'review', 'ready', 'published', 'archived');
create type public.data_classification as enum ('observed', 'estimated', 'manual', 'ai_suggestion');
create type public.task_status as enum ('open', 'in_progress', 'done', 'dismissed');
create type public.task_priority as enum ('urgent', 'high', 'medium', 'low');

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  domain text not null,
  property_url text,
  is_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, domain),
  unique (id, user_id)
);

create table public.integrations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid,
  provider text not null check (provider in ('google_search_console','google_analytics','bing_webmaster','ai_provider','other')),
  status text not null default 'disconnected' check (status in ('connected','disconnected','error','pending')),
  provider_account_label text,
  granted_scopes text[] not null default '{}',
  last_synced_at timestamptz,
  last_error_code text,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);
comment on table public.integrations is 'Connection metadata only. Keep OAuth client secrets and refresh tokens in a secure server-side secret store, not in plaintext columns.';

create table public.keyword_clusters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, name),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);

create table public.keywords (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  cluster_id uuid references public.keyword_clusters(id) on delete set null,
  term text not null check (length(trim(term)) between 1 and 500),
  intent public.keyword_intent not null default 'unknown',
  priority public.editorial_priority not null default 'medium',
  classification public.data_classification not null default 'manual',
  source text not null default 'manual',
  search_volume_estimate integer check (search_volume_estimate is null or search_volume_estimate >= 0),
  difficulty_estimate numeric(6,2) check (difficulty_estimate is null or (difficulty_estimate >= 0 and difficulty_estimate <= 100)),
  country_code text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (site_id, term, country_code),
  unique (id, user_id),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  primary_keyword_id uuid references public.keywords(id) on delete set null,
  title text not null,
  slug text,
  status public.article_status not null default 'idea',
  search_intent public.keyword_intent not null default 'unknown',
  brief_markdown text,
  body_markdown text,
  meta_title text,
  meta_description text,
  canonical_url text,
  target_url text,
  due_at date,
  published_at timestamptz,
  human_approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);

create table public.article_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  article_id uuid not null references public.articles(id) on delete cascade,
  version_number integer not null check (version_number > 0),
  title text not null,
  brief_markdown text,
  body_markdown text,
  change_note text,
  source text not null default 'manual' check (source in ('manual','ai_draft','import')),
  created_at timestamptz not null default now(),
  unique (article_id, version_number),
  foreign key (article_id, user_id) references public.articles(id, user_id) on delete cascade
);

create table public.search_performance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  source text not null check (source in ('google_search_console','bing_webmaster','other')),
  property_uri text,
  report_date date not null,
  query text,
  page_url text,
  country text,
  device text,
  search_type text not null default 'web',
  clicks bigint check (clicks is null or clicks >= 0),
  impressions bigint check (impressions is null or impressions >= 0),
  ctr numeric(12,8) check (ctr is null or (ctr >= 0 and ctr <= 1)),
  average_position numeric(12,4) check (average_position is null or average_position >= 0),
  dimensions jsonb not null default '{}',
  retrieved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);
create index search_performance_site_date_idx on public.search_performance(site_id, report_date desc);
create index search_performance_query_idx on public.search_performance(site_id, query);

create table public.analytics_performance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  property_id text,
  report_date date not null,
  landing_page text,
  source_medium text,
  sessions bigint check (sessions is null or sessions >= 0),
  engaged_sessions bigint check (engaged_sessions is null or engaged_sessions >= 0),
  engagement_rate numeric(12,8),
  conversions numeric(18,4),
  dimensions jsonb not null default '{}',
  retrieved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);
create index analytics_performance_site_date_idx on public.analytics_performance(site_id, report_date desc);

create table public.backlinks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  source_provider text not null,
  source_url text not null,
  target_url text not null,
  anchor_text text,
  link_type text,
  first_seen_at date,
  last_seen_at date,
  is_lost boolean not null default false,
  classification public.data_classification not null default 'observed',
  retrieved_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (site_id, source_provider, source_url, target_url),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);

create table public.seo_audits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  crawler_name text not null,
  status text not null default 'queued' check (status in ('queued','running','completed','failed','cancelled')),
  started_at timestamptz,
  finished_at timestamptz,
  urls_discovered integer not null default 0,
  urls_crawled integer not null default 0,
  config jsonb not null default '{}',
  summary jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);

create table public.seo_audit_issues (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  audit_id uuid not null references public.seo_audits(id) on delete cascade,
  site_id uuid not null,
  url text not null,
  issue_code text not null,
  severity text not null check (severity in ('critical','high','medium','low','info')),
  title text not null,
  evidence text,
  recommendation text,
  status text not null default 'open' check (status in ('open','fixed','ignored')),
  created_at timestamptz not null default now(),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade,
  foreign key (audit_id, user_id) references public.seo_audits(id, user_id) on delete cascade
);

create table public.ai_visibility_tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  prompt text not null,
  provider text not null,
  model text,
  tested_at timestamptz not null default now(),
  locale text,
  answer_excerpt text,
  brand_mentioned boolean,
  site_cited boolean,
  cited_urls text[] not null default '{}',
  capture_method text not null default 'manual' check (capture_method in ('manual','api')),
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now(),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);

create table public.seo_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid not null,
  title text not null,
  description text,
  priority public.task_priority not null default 'medium',
  status public.task_status not null default 'open',
  source_type text,
  source_reference text,
  due_at date,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (site_id, user_id) references public.sites(id, user_id) on delete cascade
);

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  site_id uuid references public.sites(id) on delete set null,
  action text not null,
  entity_type text,
  entity_id uuid,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- updated_at triggers
create trigger sites_updated_at before update on public.sites for each row execute function public.set_updated_at();
create trigger integrations_updated_at before update on public.integrations for each row execute function public.set_updated_at();
create trigger keyword_clusters_updated_at before update on public.keyword_clusters for each row execute function public.set_updated_at();
create trigger keywords_updated_at before update on public.keywords for each row execute function public.set_updated_at();
create trigger articles_updated_at before update on public.articles for each row execute function public.set_updated_at();
create trigger seo_tasks_updated_at before update on public.seo_tasks for each row execute function public.set_updated_at();

-- RLS policies. Each table is scoped to the authenticated owner.
do $$
declare t text;
begin
  foreach t in array array[
    'sites','integrations','keyword_clusters','keywords','articles','article_versions',
    'search_performance','analytics_performance','backlinks','seo_audits',
    'seo_audit_issues','ai_visibility_tests','seo_tasks','activity_logs'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t || '_owner_all', t);
  end loop;
end $$;

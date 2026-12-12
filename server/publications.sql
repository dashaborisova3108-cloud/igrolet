-- New table only: this migration does not change existing drafts, published_games, or storage policies.
create table if not exists public.igrolet_publications (
  id uuid primary key,
  published_at timestamptz not null default now(),
  snapshot jsonb not null,
  art_hashes text[] not null default '{}'
);

create index if not exists igrolet_publications_date_idx
  on public.igrolet_publications (published_at desc, id desc);

alter table public.igrolet_publications enable row level security;
revoke all on table public.igrolet_publications from public, anon, authenticated;
grant select, insert on table public.igrolet_publications to service_role;

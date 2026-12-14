-- Separate from the existing walk-v1 catalog; run once in the team project.
create table if not exists public.igrolet_director_publications (
  id uuid primary key default gen_random_uuid(),
  published_at timestamptz not null default now(),
  project_id text not null check (project_id ~ '^[0-9a-f]{64}$'),
  title text not null check (char_length(title) between 2 and 130),
  nickname text not null check (char_length(nickname) between 2 and 20),
  dimension text not null check (dimension in ('2d', '3d')),
  project jsonb not null,
  unique (project_id, title, nickname)
);
create index if not exists igrolet_director_publications_recent
  on public.igrolet_director_publications (published_at desc, id desc);
alter table public.igrolet_director_publications enable row level security;
revoke all on table public.igrolet_director_publications from public, anon, authenticated;
grant select, insert on table public.igrolet_director_publications to service_role;

-- Only the server can write/read objects directly. The catalog serves only
-- files referenced by an already-published game.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('igrolet-director-art', 'igrolet-director-art', false, 6291456,
        array['image/jpeg','model/gltf-binary'])
on conflict (id) do nothing;

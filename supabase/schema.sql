-- Hausplaner: Tabelle für Projekte in Supabase (Projekt „gesichert“)
-- Einmalig im Supabase-Dashboard unter "SQL Editor" ausführen.
-- Jede Zeile = ein Projekt (Projektdaten + Ansicht als JSON).
-- Nur angemeldete, nicht-anonyme Nutzer; jeder sieht nur seine eigenen Projekte.
-- Tabellenname mit Präfix, damit weitere Apps im selben Supabase-Projekt Platz haben.

create table if not exists public.hausplaner_projects (
  id          text primary key,
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);
create index if not exists hausplaner_projects_owner_idx on public.hausplaner_projects (owner);

alter table public.hausplaner_projects enable row level security;
alter table public.hausplaner_projects force row level security;
revoke all on public.hausplaner_projects from anon;

drop policy if exists "hausplaner_select_own" on public.hausplaner_projects;
drop policy if exists "hausplaner_insert_own" on public.hausplaner_projects;
drop policy if exists "hausplaner_update_own" on public.hausplaner_projects;
drop policy if exists "hausplaner_delete_own" on public.hausplaner_projects;
create policy "hausplaner_select_own" on public.hausplaner_projects for select to authenticated
  using (owner = (select auth.uid()) and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);
create policy "hausplaner_insert_own" on public.hausplaner_projects for insert to authenticated
  with check (owner = (select auth.uid()) and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);
create policy "hausplaner_update_own" on public.hausplaner_projects for update to authenticated
  using (owner = (select auth.uid()) and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false)
  with check (owner = (select auth.uid()));
create policy "hausplaner_delete_own" on public.hausplaner_projects for delete to authenticated
  using (owner = (select auth.uid()) and coalesce(((select auth.jwt()) ->> 'is_anonymous')::boolean, false) = false);

-- Änderungszeit automatisch setzen
create or replace function public.hausplaner_projects_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists hausplaner_projects_touch on public.hausplaner_projects;
create trigger hausplaner_projects_touch before update on public.hausplaner_projects
  for each row execute function public.hausplaner_projects_touch();

-- Hausplaner: Tabelle für Projekte in Supabase
-- Einmalig im Supabase-Dashboard unter "SQL Editor" ausführen.
-- Jede Zeile = ein Projekt (Projektdaten + Ansicht als JSON). Jeder angemeldete Nutzer sieht nur seine eigenen Projekte.

create table if not exists public.projects (
  id          text primary key,
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);

alter table public.projects enable row level security;

drop policy if exists "projects_select_own" on public.projects;
drop policy if exists "projects_insert_own" on public.projects;
drop policy if exists "projects_update_own" on public.projects;
drop policy if exists "projects_delete_own" on public.projects;
create policy "projects_select_own" on public.projects for select to authenticated using (owner = auth.uid());
create policy "projects_insert_own" on public.projects for insert to authenticated with check (owner = auth.uid());
create policy "projects_update_own" on public.projects for update to authenticated using (owner = auth.uid()) with check (owner = auth.uid());
create policy "projects_delete_own" on public.projects for delete to authenticated using (owner = auth.uid());

-- Änderungszeit automatisch setzen
create or replace function public.projects_touch() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists projects_touch on public.projects;
create trigger projects_touch before update on public.projects for each row execute function public.projects_touch();

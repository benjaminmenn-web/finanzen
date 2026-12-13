-- Finanzen: Datenbank-Einrichtung für Supabase
-- Im Supabase-Dashboard: SQL Editor → New query → alles einfügen → Run.
-- Gespeichert wird nur Chiffretext: Supabase kann deine Daten nicht lesen.

create table if not exists public.vault (
  user_id    uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  id         text        not null,
  data       text        not null,          -- verschlüsselt (AES-256-GCM), Base64
  rev        bigint      not null default 1, -- Versionszähler gegen gleichzeitiges Überschreiben
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Zeitstempel immer vom Server
create or replace function public.vault_touch() returns trigger language plpgsql as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
drop trigger if exists vault_touch on public.vault;
create trigger vault_touch before insert or update on public.vault for each row execute function public.vault_touch();

-- Jeder sieht und ändert nur seine eigenen Zeilen
alter table public.vault enable row level security;
drop policy if exists "vault_own" on public.vault;
create policy "vault_own" on public.vault for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Zugriffsrechte für die Daten-API (bei neuen Projekten seit Mai 2026 ausdrücklich nötig)
revoke all on table public.vault from anon;
grant select, insert, update, delete on table public.vault to authenticated;

-- Ablage für Belege (Dateien sind ebenfalls verschlüsselt)
insert into storage.buckets (id, name, public) values ('belege', 'belege', false) on conflict (id) do nothing;
drop policy if exists "belege_own_select" on storage.objects;
drop policy if exists "belege_own_insert" on storage.objects;
drop policy if exists "belege_own_update" on storage.objects;
drop policy if exists "belege_own_delete" on storage.objects;
create policy "belege_own_select" on storage.objects for select to authenticated using (bucket_id = 'belege' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "belege_own_insert" on storage.objects for insert to authenticated with check (bucket_id = 'belege' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "belege_own_update" on storage.objects for update to authenticated using (bucket_id = 'belege' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "belege_own_delete" on storage.objects for delete to authenticated using (bucket_id = 'belege' and (storage.foldername(name))[1] = (select auth.uid())::text);

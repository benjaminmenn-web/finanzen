-- Erinnerungen: Einrichtung für Supabase (zusätzlich zu setup.sql, darf mehrfach ausgeführt werden)
-- Im Supabase-Dashboard: SQL Editor → New query → alles einfügen → Run.
-- Der Server kennt nur Uhrzeiten und Wochentage. Die Texte bleiben auf dem Gerät.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Interne Einstellungen: für niemanden über die Daten-API lesbar, außer für die eigene Funktion
create table if not exists public.push_config (
  id            int  primary key default 1 check (id = 1),
  url           text not null,
  secret        text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  vapid_public  text,
  vapid_private jsonb,
  last_request  bigint
);
alter table public.push_config enable row level security;
revoke all on table public.push_config from anon, authenticated;
insert into public.push_config (id, url) values (1, 'https://comglclfgdulyzlyyhcm.supabase.co/functions/v1/erinnern')
  on conflict (id) do update set url = excluded.url;

-- Ein Eintrag je Gerät
create table if not exists public.push_subs (
  endpoint   text        primary key check (length(endpoint) < 1000 and endpoint ~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*notify\.windows\.com)/'),
  user_id    uuid        not null default auth.uid() references auth.users(id) on delete cascade,
  tz         text        not null,
  times      jsonb       not null default '[]', -- [{"t":"07:00","d":[1,2,3,4,5]}], 0 = Sonntag
  test       boolean     not null default false,
  last_sent  timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "push_own" on public.push_subs;
create policy "push_own" on public.push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on table public.push_subs from anon, authenticated;
grant select, delete on table public.push_subs to authenticated;
grant insert (endpoint, tz, times, test), update (endpoint, tz, times, test) on table public.push_subs to authenticated;

-- Eingaben prüfen, damit ein fehlerhafter Eintrag den Versand nicht stört. Geänderte Zeiten gelten ab jetzt.
create or replace function public.push_check() returns trigger language plpgsql set search_path = '' as $$
begin
  perform now() at time zone new.tz;
  if jsonb_typeof(new.times) <> 'array' or jsonb_array_length(new.times) > 100
     or exists (select 1 from jsonb_array_elements(new.times) x where coalesce(x->>'t', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' or jsonb_typeof(x->'d') is distinct from 'array')
  then raise exception 'Ungültige Zeiten'; end if;
  if tg_op = 'INSERT' or new.times is distinct from old.times or new.tz is distinct from old.tz then new.last_sent := now(); end if;
  return new;
end $$;
drop trigger if exists push_check on public.push_subs;
create trigger push_check before insert or update on public.push_subs for each row execute function public.push_check();

-- Fällig: Testnachricht oder eine Uhrzeit der letzten 10 Minuten (Ortszeit), die noch nicht gesendet wurde
create or replace function public.push_due() returns setof public.push_subs language sql stable set search_path = '' as $$
  select s.* from public.push_subs s, lateral (select now() at time zone s.tz as l) n
  where s.test or exists (
    select 1 from jsonb_array_elements(s.times) x, lateral (select date_trunc('day', n.l) + (x->>'t')::time as at) a
    where x->'d' @> to_jsonb(extract(dow from n.l)::int)
      and a.at <= n.l and a.at > n.l - interval '10 minutes' and a.at > s.last_sent at time zone s.tz)
$$;

-- Holt die fälligen Geräte und merkt sie als gesendet (nur für die Funktion „erinnern“)
create or replace function public.push_claim() returns setof text language sql set search_path = '' as $$
  update public.push_subs set test = false, last_sent = now()
  where endpoint in (select endpoint from public.push_due()) returning endpoint
$$;

-- Jede Minute: Funktion nur aufrufen, wenn etwas zu tun ist
create or replace function public.push_tick() returns void language plpgsql set search_path = '' as $$
declare c public.push_config; r bigint;
begin
  select * into c from public.push_config where id = 1;
  if c.vapid_public is null or exists (select 1 from public.push_due()) then
    select net.http_post(url := c.url, headers := jsonb_build_object('Content-Type', 'application/json', 'x-erinnern', c.secret), body := '{}'::jsonb) into r;
    update public.push_config set last_request = r where id = 1;
  end if;
end $$;

-- Für die App: öffentlicher Schlüssel und Ergebnis des letzten Aufrufs (zur Fehlersuche)
create or replace function public.push_status() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('key', c.vapid_public, 'http', (select r.status_code from net._http_response r where r.id = c.last_request)) from public.push_config c where c.id = 1
$$;

revoke all on function public.push_due(), public.push_claim(), public.push_tick(), public.push_status(), public.push_check() from public, anon, authenticated;
grant execute on function public.push_status() to authenticated;
grant execute on function public.push_due(), public.push_claim() to service_role;
grant select, update on table public.push_config to service_role;
grant select, update, delete on table public.push_subs to service_role;

select cron.schedule('erinnern', '* * * * *', 'select public.push_tick()');

-- AUSC / schema inicial. Execute no SQL Editor do Supabase.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'operator' check (role in ('admin','operator')),
  display_name text,
  created_at timestamptz not null default now()
);

-- Cria automaticamente um perfil limitado para cada novo usuário autenticado.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, role, display_name)
  values (new.id, 'operator', coalesce(new.raw_user_meta_data ->> 'display_name', 'Operador'))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table if not exists public.operation_state (
  id integer primary key default 1 check (id = 1),
  current_deaths integer not null default 0 check (current_deaths between 0 and 100),
  maximum_deaths integer not null default 100 check (maximum_deaths = 100),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.operation_state(id) values (1) on conflict do nothing;

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  description text,
  photo_url text,
  latitude double precision not null,
  longitude double precision not null,
  on_us_map boolean not null default true,
  status text not null default 'RASTREAMENTO',
  destination_latitude double precision,
  destination_longitude double precision,
  route jsonb not null default '[]'::jsonb,
  movement_started_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.incident_movements (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  recorded_at timestamptz not null default now(),
  recorded_by uuid references auth.users(id),
  note text
);

create table if not exists public.incident_documents (
  id uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  title text not null,
  document_type text not null default 'DOCUMENTO',
  body text not null default '',
  classification text not null default 'TOP SECRET',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.locations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  state_code text not null,
  state_name text not null,
  category text not null default 'PONTO DE INTERESSE',
  latitude double precision not null,
  longitude double precision not null,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  state_code text not null,
  latitude double precision not null,
  longitude double precision not null,
  venue_type text not null default 'TEATRO',
  created_at timestamptz not null default now()
);

create table if not exists public.watch_requests (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues(id) on delete cascade,
  requested_by uuid not null references auth.users(id),
  status text not null default 'VIGIA INSTALADA'
    check (status in ('NÃO MONITORADO','VIGIA INSTALADA','ALERTA DE EMERGÊNCIA')),
  created_at timestamptz not null default now(),
  unique(venue_id, requested_by)
);

create table if not exists public.emergency_alerts (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues(id),
  incident_id uuid references public.incidents(id),
  message text,
  triggered_by uuid not null references auth.users(id),
  triggered_at timestamptz not null default now(),
  active boolean not null default true
);

create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.current_user_role()
returns text language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

alter table public.profiles enable row level security;
alter table public.operation_state enable row level security;
alter table public.incidents enable row level security;
alter table public.incident_movements enable row level security;
alter table public.incident_documents enable row level security;
alter table public.locations enable row level security;
alter table public.venues enable row level security;
alter table public.watch_requests enable row level security;
alter table public.emergency_alerts enable row level security;
alter table public.admin_audit_log enable row level security;

-- Leitura compartilhada para usuários autenticados.
create policy "profiles self read" on public.profiles for select to authenticated using (id = auth.uid() or public.current_user_role()='admin');
create policy "operation read" on public.operation_state for select to authenticated using (true);
create policy "incidents read" on public.incidents for select to authenticated using (true);
create policy "movements read" on public.incident_movements for select to authenticated using (true);
create policy "documents read" on public.incident_documents for select to authenticated using (true);
create policy "locations read" on public.locations for select to authenticated using (true);
create policy "venues read" on public.venues for select to authenticated using (true);
create policy "watch read" on public.watch_requests for select to authenticated using (true);
create policy "alerts read" on public.emergency_alerts for select to authenticated using (true);
create policy "audit admin read" on public.admin_audit_log for select to authenticated using (public.current_user_role()='admin');

-- Escrita administrativa: exclusivamente role admin.
create policy "admin operation update" on public.operation_state for update to authenticated using (public.current_user_role()='admin') with check (public.current_user_role()='admin');
create policy "admin incidents all" on public.incidents for all to authenticated using (public.current_user_role()='admin') with check (public.current_user_role()='admin');
create policy "admin movements all" on public.incident_movements for all to authenticated using (public.current_user_role()='admin') with check (public.current_user_role()='admin');
create policy "admin documents all" on public.incident_documents for all to authenticated using (public.current_user_role()='admin') with check (public.current_user_role()='admin');
create policy "admin locations all" on public.locations for all to authenticated using (public.current_user_role()='admin') with check (public.current_user_role()='admin');
create policy "admin venues all" on public.venues for all to authenticated using (public.current_user_role()='admin') with check (public.current_user_role()='admin');
create policy "admin alerts all" on public.emergency_alerts for all to authenticated using (public.current_user_role()='admin') with check (public.current_user_role()='admin');
create policy "admin audit insert" on public.admin_audit_log for insert to authenticated with check (public.current_user_role()='admin');

-- Operadores podem solicitar/remover apenas suas próprias vigias.
create policy "operator request watch" on public.watch_requests for insert to authenticated
  with check (requested_by = auth.uid() and public.current_user_role()='operator' and status='VIGIA INSTALADA');
create policy "operator remove own watch" on public.watch_requests for delete to authenticated
  using (requested_by = auth.uid() and public.current_user_role()='operator');
create policy "admin manage watches" on public.watch_requests for all to authenticated
  using (public.current_user_role()='admin') with check (public.current_user_role()='admin');

-- Habilite Realtime para tabelas compartilhadas pelo painel Database > Publications, se necessário.


-- AUSC: habilitação idempotente do Realtime para as tabelas compartilhadas.
do $$
declare t text;
begin
  foreach t in array array[
    'operation_state','incidents','incident_movements',
    'incident_documents','locations','venues','watch_requests','emergency_alerts'
  ] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

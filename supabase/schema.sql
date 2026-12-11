-- Lotería compartida · esquema de base de datos
-- Copia todo este archivo en Supabase → SQL Editor → New query → Run.

-- 1) Participaciones: cada fila es de una persona y solo ella la ve.
create table if not exists public.participaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sorteo text not null,
  numero text not null check (numero ~ '^[0-9]{5}$'),
  jugado numeric(12,4) not null check (jugado > 0 and jugado <= 100000),
  jugado_texto text,
  origen text check (char_length(origen) <= 80),
  created_at timestamptz not null default now()
);
create index if not exists participaciones_user_idx on public.participaciones (user_id, sorteo);
create index if not exists participaciones_sorteo_idx on public.participaciones (sorteo, numero);

alter table public.participaciones enable row level security;

drop policy if exists "ver lo mío" on public.participaciones;
drop policy if exists "añadir lo mío" on public.participaciones;
drop policy if exists "cambiar lo mío" on public.participaciones;
drop policy if exists "borrar lo mío" on public.participaciones;
create policy "ver lo mío" on public.participaciones for select to authenticated using (user_id = auth.uid());
create policy "añadir lo mío" on public.participaciones for insert to authenticated with check (user_id = auth.uid());
create policy "cambiar lo mío" on public.participaciones for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "borrar lo mío" on public.participaciones for delete to authenticated using (user_id = auth.uid());

-- 2) Estado de cada sorteo (resultados). Solo lo usa el servidor (sin políticas = nadie más).
create table if not exists public.sorteos (
  id text primary key,
  estado text not null default 'pendiente', -- pendiente | en_curso | terminado | oficial
  fuente text,                               -- elpais | manual
  resultados jsonb,                          -- números principales (+ pedrea si es manual)
  actualizado_at timestamptz,
  comprobando_desde timestamptz,
  ultimo_error text,
  avisos_at timestamptz
);
alter table public.sorteos enable row level security;
drop policy if exists "leer sorteos" on public.sorteos;

-- 3) Premio de cada número (por décimo de 20 €). Solo lo usa el servidor, para que nadie
--    pueda ver qué números han apuntado los demás.
create table if not exists public.premios (
  sorteo text not null,
  numero text not null,
  premio_decimo numeric(12,2) not null,
  primary key (sorteo, numero)
);
alter table public.premios enable row level security;
drop policy if exists "leer premios" on public.premios;

-- 4) Suscripciones a notificaciones del móvil.
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sub jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "mis avisos" on public.push_subs;
create policy "mis avisos" on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 5) Permisos. Los proyectos nuevos de Supabase ya no los dan por defecto.
--    Las reglas de arriba (RLS) siguen decidiendo qué filas ve cada uno.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on public.participaciones to authenticated;
grant select, insert, update, delete on public.push_subs to authenticated;
grant all on public.participaciones, public.sorteos, public.premios, public.push_subs to service_role;

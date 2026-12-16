-- FIVE — tabla para la copia en la nube.
-- Ejecutar una vez en Supabase: SQL Editor → New query → pegar → Run.
-- Cada usuario tiene una sola fila con todo su historial (JSON).
-- RLS garantiza que cada persona solo puede leer y escribir su propia fila.

create table if not exists public.five_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.five_state enable row level security;

-- Permisos de la API: los proyectos nuevos de Supabase ya no los dan solos.
-- Sin esto, la app recibe "permission denied" (403). Sin DELETE a propósito.
grant select, insert, update on table public.five_state to authenticated;

drop policy if exists "five: leer lo propio" on public.five_state;
create policy "five: leer lo propio" on public.five_state
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "five: crear lo propio" on public.five_state;
create policy "five: crear lo propio" on public.five_state
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "five: actualizar lo propio" on public.five_state;
create policy "five: actualizar lo propio" on public.five_state
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Sin política de borrado: la app nunca borra la copia en la nube.

-- 2026-12-16: los proyectos de Supabase daban además TRUNCATE, TRIGGER y REFERENCES a anon y
-- authenticated. La app no los usa (y TRUNCATE no respeta RLS): se quitan. Revertir = GRANT de lo mismo.
revoke truncate, trigger, references on table public.five_state from anon, authenticated;

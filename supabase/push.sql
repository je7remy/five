-- Constante — recordatorios con Web Push.
-- Una fila por dispositivo suscrito. La Edge Function «recordatorios» la lee con la clave
-- de servicio; cada persona solo ve, crea y borra sus propios dispositivos.

create table if not exists public.push_subs (
  endpoint   text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  tz         text not null default 'UTC',
  last_run   timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists push_subs_user on public.push_subs (user_id);
-- Intentos fallidos seguidos del aviso pendiente (la función reintenta hasta 3 veces). 2026-12-16.
alter table public.push_subs add column if not exists fails smallint not null default 0;

alter table public.push_subs enable row level security;
grant select, insert, update, delete on table public.push_subs to authenticated;
-- La Edge Function usa la clave de servicio: sin estos GRANT ve la tabla vacía (los proyectos
-- nuevos de Supabase no los dan solos). Ocurrió el 2026-12-16: los avisos no salían.
grant select, insert, update, delete on table public.push_subs to service_role;
grant select on table public.five_state to service_role;

drop policy if exists "push: leer lo propio" on public.push_subs;
create policy "push: leer lo propio" on public.push_subs
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "push: crear lo propio" on public.push_subs;
create policy "push: crear lo propio" on public.push_subs
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "push: actualizar lo propio" on public.push_subs;
create policy "push: actualizar lo propio" on public.push_subs
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "push: borrar lo propio" on public.push_subs;
create policy "push: borrar lo propio" on public.push_subs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Claves VAPID y secreto del cron: viven en Vault, nunca en el repositorio. Se crean una vez:
--   select vault.create_secret('<clave pública VAPID>', 'vapid_public');
--   select vault.create_secret('<clave privada VAPID>', 'vapid_private');
--   select vault.create_secret('<secreto aleatorio>',   'recordatorios_secret');
-- La Edge Function las lee con esta función, que solo puede ejecutar la clave de servicio.
create or replace function public.recordatorios_config()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'vapid_public',  (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public'),
    'vapid_private', (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private'),
    'cron_secret',   (select decrypted_secret from vault.decrypted_secrets where name = 'recordatorios_secret')
  );
$$;
revoke execute on function public.recordatorios_config() from public, anon, authenticated;
grant execute on function public.recordatorios_config() to service_role;

-- Tarea cada 5 minutos que llama a la función.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

select cron.unschedule('constante-recordatorios')
  where exists (select 1 from cron.job where jobname = 'constante-recordatorios');
select cron.schedule(
  'constante-recordatorios',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://ksyntfuuzvrhfxeezjhe.supabase.co/functions/v1/recordatorios',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'recordatorios_secret')
    ),
    body := '{}'::jsonb,
    -- 2026-12-20: pg_net corta a los 5 s por defecto y los arranques en frío
    -- de la función a veces tardan más (respuesta sin estado en net._http_response).
    timeout_milliseconds := 30000
  );
  $$
);

-- 2026-12-16: fuera los permisos que la app no usa (ver schema.sql).
revoke truncate, trigger, references on table public.push_subs from anon, authenticated;

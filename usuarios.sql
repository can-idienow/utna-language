-- =====================================================================
-- usuarios.sql — ejecútalo en Supabase → SQL Editor DESPUÉS de schema.sql.
-- Crea: tabla de usuarios con rol, trigger de alta automática desde
-- Authentication, y un historial de cambios que cada usuario ve solo
-- de sí mismo. Reemplaza a la tabla staff_access.
-- =====================================================================

-- 1. TABLA DE USUARIOS ------------------------------------------------
-- Una fila por cuenta de Authentication (mismo id). Sirve para guardar
-- el rol y el estado; nunca guardes contraseñas aquí.
create table public.usuarios (
  id         uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  nombre     text,
  rol        text not null default 'Empleado'
             check (rol in ('Empleado', 'Administrador')),  -- amplía la lista si hace falta
  activo     boolean not null default true,                 -- false = acceso suspendido
  created_at timestamptz not null default now()
);

-- 2. TRIGGER: alta automática al crear un usuario en Authentication ---
-- security definer: corre con permisos del dueño, porque el usuario recién
-- creado aún no tiene permiso para escribir en public.usuarios.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.usuarios (id, email, nombre, rol)
  values (
    new.id,
    new.email,
    -- Si al crear la cuenta se envía {"nombre": "..."} se usa; si no, la parte previa al @
    coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)),
    'Empleado'                                   -- rol por defecto
  )
  on conflict (id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3. USUARIOS QUE YA EXISTÍAN (para que no se queden sin fila) --------
insert into public.usuarios (id, email, nombre)
select id, email, split_part(email, '@', 1) from auth.users
on conflict (id) do nothing;

-- 4. AUTORIZACIÓN: ahora depende de public.usuarios -------------------
-- Las políticas de students ya llaman a is_staff(), así que se actualizan solas.
create or replace function public.is_staff() returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.usuarios where id = auth.uid() and activo);
$$;

drop table if exists public.staff_access cascade;   -- ya no se necesita

-- 5. RLS DE USUARIOS: cada quien solo ve SU fila ----------------------
-- No hay políticas de insert/update/delete: nadie puede cambiarse el rol
-- desde la app. Los cambios de rol se hacen desde el SQL Editor.
alter table public.usuarios enable row level security;

create policy "cada usuario ve su propia fila" on public.usuarios
  for select to authenticated using (id = auth.uid());

-- 6. HISTORIAL DE CAMBIOS ---------------------------------------------
create table public.historial_cambios (
  id            bigint generated always as identity primary key,
  usuario_id    uuid references public.usuarios(id) on delete set null,
  accion        text not null check (accion in ('Alta', 'Edición', 'Eliminación')),
  alumno_id     uuid,                -- sin FK: debe sobrevivir si el alumno se elimina
  alumno_nombre text,
  detalle       jsonb,               -- Edición: {antes, despues}; Alta/Eliminación: el registro
  created_at    timestamptz not null default now()
);
create index on public.historial_cambios (usuario_id, created_at desc);

-- 7. TRIGGER: registra cada alta, edición y eliminación de alumnos ----
-- auth.uid() es quien hizo la petición desde la app.
create function public.log_student_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.historial_cambios (usuario_id, accion, alumno_id, alumno_nombre, detalle)
    values (auth.uid(), 'Alta', new.id, new.name, to_jsonb(new));
  elsif tg_op = 'UPDATE' then
    insert into public.historial_cambios (usuario_id, accion, alumno_id, alumno_nombre, detalle)
    values (auth.uid(), 'Edición', new.id, new.name,
            jsonb_build_object('antes', to_jsonb(old), 'despues', to_jsonb(new)));
  else
    insert into public.historial_cambios (usuario_id, accion, alumno_id, alumno_nombre, detalle)
    values (auth.uid(), 'Eliminación', old.id, old.name, to_jsonb(old));
    return old;
  end if;
  return new;
end $$;

create trigger students_log
  after insert or update or delete on public.students
  for each row execute function public.log_student_change();

-- 8. RLS DEL HISTORIAL: cada empleado ve únicamente SUS cambios -------
-- Sin políticas de escritura: el historial no se puede alterar desde la app.
alter table public.historial_cambios enable row level security;

create policy "cada usuario ve sus propios cambios" on public.historial_cambios
  for select to authenticated
  using (usuario_id = auth.uid() and public.is_staff());

-- 9. Las funciones internas no deben poder llamarse desde la API pública
revoke execute on function public.handle_new_user()   from public, anon, authenticated;
revoke execute on function public.log_student_change() from public, anon, authenticated;

-- =====================================================================
-- USO
-- · Últimos 20 cambios del usuario actual (desde la app o SQL):
--     select accion, alumno_nombre, created_at
--     from public.historial_cambios order by created_at desc limit 20;
-- · Cambiar un rol o suspender una cuenta (SQL Editor):
--     update public.usuarios set rol = 'Administrador' where email = 'correo@utna.edu.mx';
--     update public.usuarios set activo = false        where email = 'correo@utna.edu.mx';
-- =====================================================================

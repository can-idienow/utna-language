-- =====================================================================
-- schema.sql — ejecútalo en Supabase → SQL Editor (una sola vez).
-- Crea tablas, validaciones y políticas RLS (seguridad en la base de datos).
-- =====================================================================

-- 1. Personal autorizado: quien esté aquí puede usar el panel.
create table public.staff_access (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- 2. Alumnos. ("group" es palabra reservada en SQL, por eso group_name.)
create table public.students (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  email          text not null,
  career         text not null,
  group_name     text not null,
  modality       text not null check (modality in ('Normal (escolarizada)','Mixta','Virtual')),
  exam1          int  not null check (exam1 between 0 and 100),
  exam2          int  not null check (exam2 between 0 and 100),
  manual_average int  check (manual_average between 0 and 100),
  manual_level   text check (manual_level in ('A1','A2','B1','B2','C1','C2')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- 3. Actualiza updated_at en cada modificación.
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger students_touch before update on public.students
  for each row execute function public.touch_updated_at();

-- 4. Función auxiliar: ¿el usuario actual es personal autorizado?
create function public.is_staff() returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.staff_access where user_id = auth.uid());
$$;

-- 5. RLS: sin política, nadie accede. Aquí solo entra el personal autorizado.
alter table public.students     enable row level security;
alter table public.staff_access enable row level security;

create policy "staff gestiona alumnos" on public.students
  for all to authenticated using (public.is_staff()) with check (public.is_staff());

create policy "cada usuario ve su propia fila" on public.staff_access
  for select to authenticated using (user_id = auth.uid());

-- 6. (Obsoleto) El acceso ahora se gestiona con usuarios.sql; staff_access se elimina allí.

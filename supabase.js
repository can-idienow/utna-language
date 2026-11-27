// =====================================================================
// supabase.js — cliente de Supabase, autenticación y acceso a datos.
// app.js solo habla con este archivo; aquí se centraliza todo lo de red.
// =====================================================================
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { SUPABASE_URL, SUPABASE_KEY } from "./config.js";

// ¿Ya se rellenó config.js? Si no, la app bloquea el acceso (no simula login).
export const configured =
  Boolean(SUPABASE_URL && SUPABASE_KEY) && !SUPABASE_URL.includes("TU-PROYECTO");

const sb = configured ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;

// ---------- AUTENTICACIÓN ----------

// Devuelve el usuario con sesión válida (restaura la sesión al recargar) o null.
export async function currentUser() {
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}

// Inicia sesión con correo y contraseña. Lanza error si son incorrectos.
export async function signIn(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export const signOut = () => sb.auth.signOut();

// Avisa cuando la sesión termina (por ejemplo, expira o se cierra en otra pestaña).
export function onSignedOut(callback) {
  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") callback(); });
}

// ¿El usuario existe en la tabla usuarios y está activo? (La base de datos lo
// vuelve a comprobar con RLS: esto solo sirve para mostrar un mensaje claro.)
export async function isStaff(userId) {
  const { data, error } = await sb.from("usuarios")
    .select("activo").eq("id", userId).maybeSingle();
  if (error) throw error;
  return Boolean(data?.activo);
}

// ---------- ALUMNOS (CRUD) ----------
// La BD usa snake_case; la interfaz usa camelCase. Estas funciones traducen.

const fromRow = (r) => ({
  id: r.id, name: r.name, email: r.email, career: r.career, group: r.group_name,
  modality: r.modality, exam1: r.exam1, exam2: r.exam2,
  manualAverage: r.manual_average, manualLevel: r.manual_level,
});
const toRow = (s) => ({
  name: s.name, email: s.email, career: s.career, group_name: s.group,
  modality: s.modality, exam1: s.exam1, exam2: s.exam2,
  manual_average: s.manualAverage, manual_level: s.manualLevel,
});

export async function listStudents() {
  const { data, error } = await sb.from("students").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data.map(fromRow);
}

// Crea (sin id) o actualiza (con id). Devuelve el registro confirmado por Supabase.
export async function saveStudent(student) {
  const q = student.id
    ? sb.from("students").update(toRow(student)).eq("id", student.id)
    : sb.from("students").insert(toRow(student));
  const { data, error } = await q.select().single();
  if (error) throw error;
  return fromRow(data);
}

export async function deleteStudent(id) {
  const { error } = await sb.from("students").delete().eq("id", id);
  if (error) throw error;
}

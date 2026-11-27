// =====================================================================
// app.js — lógica de la interfaz de LinguaGrade.
// Flujo: arranque → ¿hay sesión? → login o panel → datos desde Supabase.
// =====================================================================
import * as api from "./supabase.js";

// ---------- 1. CATÁLOGOS (pendientes de validar con UTNA) ----------
const CAR = { // carrera → grupos de demostración
  "TSU en Mecánica Automotriz": ["MA-1A","MA-1B","MA-3A"],
  "TSU en Agricultura Sustentable y Protegida": ["ASP-1A","ASP-3A"],
  "TSU en Agricultura Sustentable y Protegida en Vitivinicultura": ["VIT-1A","VIT-3A"],
  "TSU en Negocios y Mercadotecnia": ["NM-1A","NM-3A"],
  "TSU en Administración": ["ADM-1A","ADM-3A","ADM-5A"],
  "TSU en Tecnologías de la Información e Innovación Digital": ["TIID-1A","TIID-3A"],
  "TSU en Contaduría": ["CON-1A","CON-3A"],
  "TSU en Mantenimiento Industrial": ["MI-1A","MI-3A"],
  "TSU en Procesos Industriales": ["PI-1A","PI-3A"],
  "TSU en Mecatrónica": ["MEC-1A","MEC-3A"],
  "TSU en Logística": ["LOG-1A","LOG-3A"],
  "TSU en Mecatrónica área Automatización": ["MAU-1A","MAU-3A"],
  "TSU en Inteligencia Artificial": ["IA-1A","IA-3A"],
};
const MOD = ["Normal (escolarizada)", "Mixta", "Virtual"];
// nivel → [descripción, fondo de la insignia, color del texto]
const LV = {
  A1:["Principiante","#FBDDE8","#8a1d47"], A2:["Elemental","#FFE3CC","#8a4300"],
  B1:["Intermedio","#FBEFC8","#6b4e00"],   B2:["Intermedio alto","#DDF3E4","#1b5e35"],
  C1:["Avanzado","#DCEBFB","#164a85"],     C2:["Maestría","#E6DEFA","#4b2fa0"],
};
const COL = ["#6046BE","#2E7D5B","#1F6FB5","#B26A00","#B23A6B"]; // colores de avatar

// ---------- 2. REGLAS DE CÁLCULO ----------
// Tabla interna de la app (pendiente de validación académica, no es oficial del MCER).
const lvl = (a) => a<50?"A1":a<60?"A2":a<70?"B1":a<80?"B2":a<90?"C1":"C2";
// Prioridad: promedio manual > calculado; nivel manual > nivel del promedio final.
const fin = (s) => {
  const calc = Math.round((s.exam1 + s.exam2) / 2);
  const avg = s.manualAverage != null ? s.manualAverage : calc;
  return { calc, avg, lv: s.manualLevel || lvl(avg) };
};

// ---------- 3. UTILIDADES ----------
const $ = (id) => document.getElementById(id);
const ini = (n) => n.trim().split(/\s+/).slice(0,2).map(w => w[0]).join("").toUpperCase();
const esc = (s) => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const opts = (a, first, sel) => (first ? `<option value="">${first}</option>` : "") +
  a.map(v => `<option${v===sel?" selected":""}>${v}</option>`).join("");
const notice = (t) => { $("notice").textContent = t || ""; $("notice").hidden = !t; };

let S = [];                          // alumnos cargados desde Supabase
let edit = null, del = null, last = null; // alumno en edición / a eliminar / foco previo

// ---------- 4. SESIÓN: mostrar login o panel ----------
function showLogin(msg) {
  $("app").hidden = true; $("login").hidden = false;
  $("cfgwarn").hidden = api.configured;
  $("lbtn").disabled = !api.configured;       // sin Supabase, acceso bloqueado
  $("lerr").hidden = !msg; $("lerr").textContent = msg || "";
  $("lpass").value = "";
}
async function showApp(user) {
  $("login").hidden = true; $("app").hidden = false;
  $("uname").textContent = user.email; $("uini").textContent = ini(user.email.split("@")[0].replace(/[._]/g," "));
  S = []; render(); notice("");
  try { S = await api.listStudents(); }      // sin datos de respaldo si falla
  catch (e) { notice("No se pudieron cargar los alumnos. Revisa tu conexión e inténtalo de nuevo."); }
  render();
}
// Comprueba que el usuario sea personal autorizado antes de mostrar nada.
async function enter(user) {
  if (!(await api.isStaff(user.id))) {
    await api.signOut();
    return showLogin("Tu cuenta no tiene acceso autorizado. Solicítalo a la coordinación de inglés.");
  }
  await showApp(user);
}
$("lform").addEventListener("submit", async (e) => {
  e.preventDefault();
  const mail = $("lmail").value.trim(), pass = $("lpass").value;
  if (!mail || !pass) return showLogin("Escribe tu correo y contraseña.");
  $("lbtn").disabled = true; $("lbtn").textContent = "Iniciando sesión…";
  try { await enter(await api.signIn(mail, pass)); }
  catch (err) {
    showLogin(/fetch|network/i.test(err.message) ? "Error de conexión. Inténtalo de nuevo." : "Correo o contraseña incorrectos.");
  } finally { $("lbtn").disabled = !api.configured; $("lbtn").textContent = "Ingresar al panel"; }
});
$("logout").onclick = async () => { $("logout").disabled = true; await api.signOut(); $("logout").disabled = false; showLogin(); };

// ---------- 5. FILTROS ----------
function fillGroupFilter() { // el grupo depende de la carrera elegida
  const c = $("fc").value, g = $("fg");
  g.disabled = !c;
  g.innerHTML = c ? opts(CAR[c], "Todos los grupos") : '<option value="">Selecciona una carrera</option>';
}
function initSelects() {
  $("fc").innerHTML = opts(Object.keys(CAR), "Todas las carreras");
  $("fm").innerHTML = opts(MOD, "Todas las modalidades");
  $("fl").innerHTML = opts(Object.keys(LV), "Todos los niveles");
  $("c").innerHTML = opts(Object.keys(CAR)); $("m").innerHTML = opts(MOD);
  $("ml").innerHTML = '<option value="">Usar nivel automático</option>' +
    Object.entries(LV).map(([k,v]) => `<option value="${k}">${k} — ${v[0]}</option>`).join("");
  fillGroupFilter();
}
// Todos los filtros se combinan (AND).
const filt = () => {
  const q = $("q").value.trim().toLowerCase(), c = $("fc").value, g = $("fg").value, m = $("fm").value, l = $("fl").value;
  return S.filter(s => { const f = fin(s);
    if (c && s.career !== c) return false; if (g && s.group !== g) return false;
    if (m && s.modality !== m) return false; if (l && f.lv !== l) return false;
    return !q || (s.name+" "+s.email+" "+f.lv+" "+LV[f.lv][0]).toLowerCase().includes(q); });
};
["q","fg","fm","fl"].forEach(i => $(i).addEventListener("input", render));
$("fc").addEventListener("change", () => { fillGroupFilter(); render(); }); // reinicia el grupo
$("clear").onclick = () => { $("q").value = ""; ["fc","fm","fl"].forEach(i => $(i).value = ""); fillGroupFilter(); render(); };

// ---------- 6. TABLA E INDICADORES ----------
function render() {
  const L = filt();
  $("tb").innerHTML = L.map(s => {
    const f = fin(s), v = LV[f.lv], man = s.manualAverage != null || s.manualLevel;
    return `<tr><td><div class="who"><div class="av" style="background:${COL[s.name.length%5]}" aria-hidden="true">${esc(ini(s.name))}</div><div><b>${esc(s.name)}</b><small>${esc(s.email)}</small></div></div></td>
<td>${esc(s.career.replace("TSU en ",""))}<small><span class="grp">${esc(s.group)}</span>${esc(s.modality)}</small></td>
<td>${s.exam1}/100</td><td>${s.exam2}/100</td>
<td><span class="fin">${f.avg}</span>${man?`<span class="fix">Corregido</span><small>Calculado: ${f.calc}</small>`:""}<div class="bar"><i style="width:${f.avg}%"></i></div></td>
<td><span class="lv" style="background:${v[1]};color:${v[2]}">${f.lv} · ${v[0]}${s.manualLevel?' <span aria-hidden="true">✎</span><span style="position:absolute;left:-9999px">asignado manualmente</span>':""}</span></td>
<td><div class="acts"><button class="ib" data-e="${s.id}" aria-label="Editar resultados de ${esc(s.name)}">Editar</button><button class="ib" data-d="${s.id}" aria-label="Eliminar a ${esc(s.name)}">Eliminar</button></div></td></tr>`;
  }).join("");
  $("empty").hidden = L.length > 0;
  $("count").textContent = `Mostrando ${L.length} de ${S.length} alumnos`;
  // Indicadores: se calculan solo con los alumnos filtrados.
  const fs = L.map(fin), cnt = {}; fs.forEach(f => cnt[f.lv] = (cnt[f.lv]||0) + 1);
  const top = Object.keys(cnt).sort((a,b) => cnt[b]-cnt[a] || a.localeCompare(b))[0];
  $("s1").textContent = L.length;
  $("s2").textContent = L.length ? Math.round(fs.reduce((a,f) => a+f.avg, 0) / L.length * 10) / 10 : 0;
  $("s3").textContent = top || "—"; $("s3d").textContent = top ? LV[top][0] : "Sin resultados";
  $("s4").textContent = fs.filter(f => f.lv==="C1" || f.lv==="C2").length;
  $("clear").hidden = !($("q").value || $("fc").value || $("fg").value || $("fm").value || $("fl").value);
}

// ---------- 7. FORMULARIO (alta y edición) ----------
// Devuelve los datos numéricos si son válidos y pinta el resultado en vivo.
function preview() {
  const a = $("x1").value, b = $("x2").value;
  const ok = a!=="" && b!=="" && +a>=0 && +a<=100 && +b>=0 && +b<=100;
  if (!ok) { $("auto").innerHTML = "<b>Resultado automático:</b> captura ambas calificaciones (0–100)."; $("fin").innerHTML = "—"; return null; }
  const s = { exam1:+a, exam2:+b, manualAverage:null, manualLevel:null };
  if ($("man").checked) { if ($("ma").value !== "") s.manualAverage = Math.round(+$("ma").value); if ($("ml").value) s.manualLevel = $("ml").value; }
  const c = fin({ exam1:+a, exam2:+b }), f = fin(s);
  $("auto").innerHTML = `<b>Resultado automático:</b> (${a} + ${b}) ÷ 2 = ${c.calc} → <b>${c.lv}</b>`;
  $("fin").innerHTML = `<span class="fin">${f.avg}/100</span> · <b>${f.lv}</b> — ${LV[f.lv][0]}`;
  return s;
}
const fillGroup = (c, sel) => $("g").innerHTML = opts(CAR[c], "", sel);
function openForm(s) {
  edit = s; last = document.activeElement;
  $("mk").textContent = s ? "EDITAR EXPEDIENTE" : "NUEVO EXPEDIENTE";
  $("mt").textContent = s ? "Editar alumno y resultados" : "Agregar alumno";
  $("save").textContent = s ? "Guardar cambios" : "Agregar alumno";
  $("n").value = s ? s.name : ""; $("e").value = s ? s.email : "";
  const c = s ? s.career : Object.keys(CAR)[0]; $("c").value = c; fillGroup(c, s && s.group);
  $("m").value = s ? s.modality : MOD[0];
  $("x1").value = s ? s.exam1 : ""; $("x2").value = s ? s.exam2 : "";
  const man = !!s && (s.manualAverage != null || !!s.manualLevel);
  $("man").checked = man; $("manbox").hidden = !man;
  $("ma").value = s && s.manualAverage != null ? s.manualAverage : ""; $("ml").value = (s && s.manualLevel) || "";
  $("err").textContent = ""; preview(); $("ov").classList.add("on"); $("n").focus();
}
function closeForm() { $("ov").classList.remove("on"); if (last) last.focus(); }
$("c").onchange = () => fillGroup($("c").value); // grupo válido de la nueva carrera
["x1","x2","ma","ml"].forEach(i => $(i).addEventListener("input", preview));
$("man").onchange = () => { $("manbox").hidden = !$("man").checked; if (!$("man").checked) { $("ma").value = ""; $("ml").value = ""; } preview(); }; // desmarcar = volver a automático
$("add").onclick = () => openForm(null);
$("x").onclick = $("cancel").onclick = closeForm;

$("save").onclick = async () => {
  const n = $("n").value.trim(), e = $("e").value.trim(), s = preview();
  if (n.length < 3) return $("err").textContent = "Escribe el nombre completo del alumno.";
  if (!/^\S+@\S+\.\S+$/.test(e)) return $("err").textContent = "Escribe un correo válido, por ejemplo nombre@utna.edu.mx.";
  if (!s) return $("err").textContent = "Las calificaciones deben ser números entre 0 y 100.";
  if ($("man").checked && $("ma").value !== "" && (+$("ma").value < 0 || +$("ma").value > 100)) return $("err").textContent = "El promedio corregido debe estar entre 0 y 100.";
  const rec = { id: edit ? edit.id : undefined, name:n, email:e, career:$("c").value, group:$("g").value, modality:$("m").value, ...s };
  $("save").disabled = true; $("err").textContent = "Guardando…";   // evita envíos repetidos
  try {
    const saved = await api.saveStudent(rec);                         // esperar confirmación de Supabase
    if (edit) S[S.indexOf(edit)] = saved; else S.unshift(saved);      // solo entonces actualizar la tabla
    render(); closeForm();
  } catch (x) { $("err").textContent = "No se pudo guardar. Verifica tu conexión y tus permisos."; }
  finally { $("save").disabled = false; }
};

// ---------- 8. ELIMINAR (con confirmación) ----------
$("tb").addEventListener("click", (ev) => {
  const b = ev.target.closest("button"); if (!b) return;
  if (b.dataset.e) openForm(S.find(s => s.id === b.dataset.e));
  if (b.dataset.d) {
    del = S.find(s => s.id === b.dataset.d); last = b;
    $("dm").textContent = `Se eliminará el registro de ${del.name} (${del.group}). Esta acción no se puede deshacer.`;
    $("ov2").classList.add("on"); $("dc").focus();
  }
});
$("dc").onclick = () => { $("ov2").classList.remove("on"); last && last.focus(); };
$("dok").onclick = async () => {
  $("dok").disabled = true;
  try { await api.deleteStudent(del.id); S = S.filter(s => s !== del); render(); $("ov2").classList.remove("on"); }
  catch (x) { $("dm").textContent = "No se pudo eliminar. Verifica tu conexión y tus permisos."; }
  finally { $("dok").disabled = false; }
};

// ---------- 9. TECLADO: Escape cierra y el foco se queda dentro del modal ----------
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") { if ($("ov2").classList.contains("on")) $("dc").click(); else if ($("ov").classList.contains("on")) closeForm(); }
  if (e.key === "Tab") {
    const o = [$("ov2"), $("ov")].find(x => x.classList.contains("on")); if (!o) return;
    const f = [...o.querySelectorAll("button,input,select")].filter(x => !x.disabled && x.offsetParent);
    if (!f.length) return; const a = f[0], z = f[f.length-1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  }
});

// ---------- 10. ARRANQUE ----------
(async function init() {
  initSelects();
  if (!api.configured) return showLogin();           // sin Supabase: login bloqueado
  api.onSignedOut(() => showLogin("Tu sesión terminó. Inicia sesión de nuevo."));
  try { const u = await api.currentUser(); u ? await enter(u) : showLogin(); }  // restaura sesión
  catch (e) { showLogin("Error de conexión. Inténtalo de nuevo."); }
})();

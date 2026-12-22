"use server";
import { revalidatePath } from "next/cache";
import { supabaseServidor, supabaseServicio } from "@/lib/supabase/server";
import { SORTEO_ID, esAdmin } from "@/lib/config";
import { leerImporte, normalizarNumero, extraerNumeros } from "@/lib/premios";
import { comprobar, enviarAvisos, avisoDePrueba, leerSorteo, calcularNumeros, hayResultados } from "@/lib/comprobar";
import { probarConexion as probarElPais } from "@/lib/elpais";
import { datosElEspanol, PEDREA_COMPLETA } from "@/lib/elespanol";

export type Respuesta = { ok: boolean; mensaje: string };

async function usuario() {
  const sb = await supabaseServidor();
  const { data } = await sb.auth.getUser();
  if (!data.user) throw new Error("Tienes que entrar con tu email.");
  return { sb, user: data.user };
}

function validar(form: FormData) {
  const numeroTxt = String(form.get("numero") ?? "").trim();
  if (!/^\d{1,5}$/.test(numeroTxt)) return { error: "El número tiene que tener 5 cifras (por ejemplo 04321)." };
  const jugadoTexto = String(form.get("jugado") ?? "").trim();
  const jugado = leerImporte(jugadoTexto);
  if (jugado === null) return { error: "No entiendo la cantidad. Escribe por ejemplo 20, 5, 4,40 o 20/7." };
  if (jugado > 100000) return { error: "Esa cantidad parece demasiado grande." };
  const origen = String(form.get("origen") ?? "").trim().slice(0, 80) || null;
  return { numero: normalizarNumero(numeroTxt), jugado, jugadoTexto, origen };
}

async function calcularSiHaceFalta(numero: string) {
  const s = await leerSorteo();
  if (!hayResultados(s)) return;
  const { data } = await supabaseServicio().from("premios").select("numero").eq("sorteo", SORTEO_ID).eq("numero", numero);
  if (!data?.length) await calcularNumeros([numero], s);
}

export async function anadirParticipacion(_: Respuesta | null, form: FormData): Promise<Respuesta> {
  try {
    const { sb } = await usuario();
    const v = validar(form);
    if ("error" in v) return { ok: false, mensaje: v.error! };
    const { error } = await sb.from("participaciones").insert({
      sorteo: SORTEO_ID, numero: v.numero, jugado: v.jugado, jugado_texto: v.jugadoTexto, origen: v.origen,
    });
    if (error) throw error;
    await calcularSiHaceFalta(v.numero).catch(() => {});
    revalidatePath("/");
    return { ok: true, mensaje: `Apuntado el ${v.numero}.` };
  } catch (e: any) {
    return { ok: false, mensaje: e.message ?? "No se ha podido guardar." };
  }
}

export async function editarParticipacion(id: string, form: FormData): Promise<Respuesta> {
  try {
    const { sb } = await usuario();
    const v = validar(form);
    if ("error" in v) return { ok: false, mensaje: v.error! };
    const { error } = await sb.from("participaciones")
      .update({ numero: v.numero, jugado: v.jugado, jugado_texto: v.jugadoTexto, origen: v.origen })
      .eq("id", id);
    if (error) throw error;
    await calcularSiHaceFalta(v.numero).catch(() => {});
    revalidatePath("/");
    return { ok: true, mensaje: "Cambios guardados." };
  } catch (e: any) {
    return { ok: false, mensaje: e.message ?? "No se ha podido guardar." };
  }
}

export async function borrarParticipacion(id: string): Promise<Respuesta> {
  try {
    const { sb } = await usuario();
    const { error } = await sb.from("participaciones").delete().eq("id", id);
    if (error) throw error;
    revalidatePath("/");
    return { ok: true, mensaje: "Borrada." };
  } catch (e: any) {
    return { ok: false, mensaje: e.message };
  }
}

export async function guardarPush(sub: { endpoint: string }): Promise<Respuesta> {
  try {
    const { user } = await usuario();
    if (!sub?.endpoint || typeof sub.endpoint !== "string") throw new Error("Suscripción no válida.");
    // Un móvil recibe los avisos de la última cuenta con la que se ha entrado en él.
    const db = supabaseServicio();
    await db.from("push_subs").delete().eq("endpoint", sub.endpoint);
    const { error } = await db.from("push_subs").insert({ endpoint: sub.endpoint, user_id: user.id, sub });
    if (error) throw error;
    return { ok: true, mensaje: "Avisos activados en este dispositivo." };
  } catch (e: any) {
    return { ok: false, mensaje: e.message };
  }
}

// ---------- Administración ----------

async function admin() {
  const u = await usuario();
  if (!esAdmin(u.user.email)) throw new Error("Solo para administración.");
  return u;
}

async function accionAdmin(fn: (userId: string) => Promise<string>): Promise<Respuesta> {
  try {
    const { user } = await admin();
    const mensaje = await fn(user.id);
    revalidatePath("/");
    revalidatePath("/admin");
    return { ok: !mensaje.startsWith("Error"), mensaje };
  } catch (e: any) {
    return { ok: false, mensaje: e.message };
  }
}

export async function comprobarAhora() {
  return accionAdmin(() => comprobar({ forzar: true }));
}

export async function enviarAvisosAhora() {
  return accionAdmin(() => enviarAvisos());
}

export async function enviarAvisoPrueba() {
  return accionAdmin((id) => avisoDePrueba(id));
}

export async function probarConexion() {
  return accionAdmin(async () => {
    let es: string;
    try {
      const d = await datosElEspanol();
      const r = d.resultados;
      es = d.completo
        ? `OK, resultados completos (Gordo ${r.primero}, pedrea ${r.pedrea.length}).`
        : d.algo
          ? `OK, sorteo en curso (Gordo: ${r.primero ?? "aún no"}, pedrea ${r.pedrea.length} de ${PEDREA_COMPLETA}).`
          : "OK, responde y aún no hay premios de este año.";
    } catch (e: any) {
      es = `Error: ${e.message}`;
    }
    let ep: string;
    try { ep = await probarElPais(); } catch (e: any) { ep = `Error: ${e.message}`; }
    return `El Español (fuente principal): ${es}\nEl País (reserva): ${ep}`;
  });
}

export async function reiniciarResultados() {
  return accionAdmin(async () => {
    const db = supabaseServicio();
    await db.from("premios").delete().eq("sorteo", SORTEO_ID);
    await db.from("sorteos").update({
      estado: "pendiente", fuente: null, resultados: null, actualizado_at: null,
      comprobando_desde: null, ultimo_error: null, avisos_at: null,
    }).eq("id", SORTEO_ID);
    return "Resultados borrados. La web vuelve a estar a la espera del sorteo.";
  });
}

export async function importarManual(_: Respuesta | null, form: FormData): Promise<Respuesta> {
  return accionAdmin(async () => {
    const uno = (k: string) => extraerNumeros(String(form.get(k) ?? ""));
    const [primero] = uno("primero");
    const [segundo] = uno("segundo");
    const [tercero] = uno("tercero");
    const cuartos = uno("cuartos");
    const quintos = uno("quintos");
    if (!primero || !segundo || !tercero) return "Error: faltan el 1º, el 2º o el 3º premio.";
    if (cuartos.length !== 2) return `Error: tiene que haber 2 cuartos premios y he leído ${cuartos.length}.`;
    if (quintos.length !== 8) return `Error: tiene que haber 8 quintos premios y he leído ${quintos.length}.`;
    const grandes = new Set([primero, segundo, tercero, ...cuartos, ...quintos]);
    const pedrea = uno("pedrea").filter((n) => !grandes.has(n));
    const resultados = { primero, segundo, tercero, cuartos, quintos, pedrea };
    const db = supabaseServicio();
    await db.from("premios").delete().eq("sorteo", SORTEO_ID);
    const { error } = await db.from("sorteos").upsert({
      id: SORTEO_ID, estado: "oficial", fuente: "manual", resultados,
      actualizado_at: new Date().toISOString(), ultimo_error: null, comprobando_desde: null,
    });
    if (error) return `Error: ${error.message}`;
    const r = await comprobar({ forzar: true });
    const aviso = pedrea.length === 1794 ? "" : ` Ojo: la pedrea debería tener 1.794 números y he leído ${pedrea.length}.`;
    return `Resultados guardados (pedrea: ${pedrea.length} números). ${r}${aviso} Revisa y pulsa «Enviar avisos» cuando estés conforme.`;
  });
}

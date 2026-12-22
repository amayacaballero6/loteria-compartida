import "server-only";
import { after } from "next/server";
import { supabaseServicio } from "./supabase/server";
import { SORTEO_ID, SORTEO_FECHA, sorteoEmpezado } from "./config";
import { estadoSorteo, premioDeNumero } from "./elpais";
import { datosElEspanol, PEDREA_COMPLETA } from "./elespanol";
import { premioPorDecimo, premioParticipacion, detallePremio, type Resultados, type Concepto } from "./premios";
import { enviarEmail, enviarPush, textoAviso, type LineaResumen } from "./avisos";

export type Sorteo = {
  id: string;
  estado: "pendiente" | "en_curso" | "terminado" | "oficial";
  fuente: "elespanol" | "elpais" | "manual" | null;
  resultados: (Partial<Resultados> & { pedrea?: string[] }) | null;
  actualizado_at: string | null;
  comprobando_desde: string | null;
  ultimo_error: string | null;
  avisos_at: string | null;
};

const db = () => supabaseServicio();

export async function leerSorteo(): Promise<Sorteo> {
  const { data } = await db().from("sorteos").select("*").eq("id", SORTEO_ID).maybeSingle();
  if (data) return data as Sorteo;
  const nuevo = { id: SORTEO_ID, estado: "pendiente" };
  await db().from("sorteos").upsert(nuevo);
  return { ...nuevo, fuente: null, resultados: null, actualizado_at: null, comprobando_desde: null, ultimo_error: null, avisos_at: null } as Sorteo;
}

export const hayResultados = (s: Sorteo) => s.estado === "terminado" || s.estado === "oficial";

function resultadosCompletos(r: Sorteo["resultados"]): Resultados | null {
  if (!r?.primero || !r.segundo || !r.tercero || r.cuartos?.length !== 2 || r.quintos?.length !== 8) return null;
  return { primero: r.primero, segundo: r.segundo, tercero: r.tercero, cuartos: r.cuartos, quintos: r.quintos, pedrea: r.pedrea ?? [] };
}

/** Desglose del premio. Con El País no tenemos la pedrea, pero se deduce de la diferencia. */
export function desglose(numero: string, premio: number, s: Sorteo): Concepto[] {
  const r = resultadosCompletos(s.resultados);
  if (!r) return premio > 0 ? [{ concepto: "Premio", importe: premio }] : [];
  const d = detallePremio(numero, r);
  const suma = d.reduce((a, c) => a + c.importe, 0);
  const resto = Math.round((premio - suma) * 100) / 100;
  if (resto === 100 && s.fuente === "elpais") d.unshift({ concepto: "Pedrea", importe: 100 });
  else if (resto !== 0) return [{ concepto: "Premio", importe: premio }];
  return d;
}

async function todasLasParticipaciones() {
  const filas: { user_id: string; numero: string; jugado: number; origen: string | null }[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await db()
      .from("participaciones")
      .select("user_id, numero, jugado, origen")
      .eq("sorteo", SORTEO_ID)
      .order("created_at")
      .range(desde, desde + 999);
    if (error) throw error;
    filas.push(...(data as any));
    if (!data || data.length < 1000) break;
  }
  return filas;
}

async function premiosGuardados(): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await db().from("premios").select("numero, premio_decimo").eq("sorteo", SORTEO_ID).range(desde, desde + 999);
    if (error) throw error;
    data?.forEach((p) => m.set(p.numero, Number(p.premio_decimo)));
    if (!data || data.length < 1000) break;
  }
  return m;
}

/** Calcula y guarda el premio de los números indicados. */
export async function calcularNumeros(numeros: string[], s: Sorteo) {
  if (!numeros.length || !hayResultados(s)) return;
  const filas: { sorteo: string; numero: string; premio_decimo: number }[] = [];
  const r = resultadosCompletos(s.resultados);
  if (s.fuente !== "elpais") {
    if (!r) throw new Error("Resultados incompletos");
    numeros.forEach((n) => filas.push({ sorteo: SORTEO_ID, numero: n, premio_decimo: premioPorDecimo(n, r) }));
  } else {
    // De 8 en 8 para no saturar la API.
    for (let i = 0; i < numeros.length; i += 8) {
      const lote = numeros.slice(i, i + 8);
      const premios = await Promise.all(lote.map((n) => premioDeNumero(n)));
      lote.forEach((n, k) => filas.push({ sorteo: SORTEO_ID, numero: n, premio_decimo: premios[k] }));
    }
  }
  for (let i = 0; i < filas.length; i += 500) {
    const { error } = await db().from("premios").upsert(filas.slice(i, i + 500));
    if (error) throw error;
  }
}

/** Números con participaciones que aún no tienen premio calculado. */
async function numerosSinPremio(todos = false) {
  const [parts, premios] = await Promise.all([todasLasParticipaciones(), premiosGuardados()]);
  const distintos = [...new Set(parts.map((p) => p.numero))];
  return todos ? distintos : distintos.filter((n) => !premios.has(n));
}

/**
 * Comprueba los resultados. La llaman el cron, el panel de administración y la
 * propia web cuando alguien entra el día del sorteo (como mucho cada 3 minutos).
 */
export async function comprobar({ forzar = false } = {}): Promise<string> {
  const s = await leerSorteo();
  const ahora = Date.now();
  // Ni siquiera forzando: antes del sorteo, El País aún sirve los resultados del año pasado.
  if (s.fuente !== "manual" && !sorteoEmpezado()) return "Todavía no es el día del sorteo: no hay nada que comprobar.";
  if (!forzar) {
    if (s.estado === "oficial" && s.avisos_at) return "Resultados oficiales ya comprobados.";
    if (s.actualizado_at && ahora - Date.parse(s.actualizado_at) < 3 * 60_000) return "Comprobado hace menos de 3 minutos.";
  }
  if (s.comprobando_desde && ahora - Date.parse(s.comprobando_desde) < 2 * 60_000) return "Ya se está comprobando.";

  // Reserva para que dos visitas a la vez no hagan el trabajo doble.
  const marca = new Date().toISOString();
  let q = db().from("sorteos").update({ comprobando_desde: marca }).eq("id", SORTEO_ID);
  q = s.comprobando_desde ? q.eq("comprobando_desde", s.comprobando_desde) : q.is("comprobando_desde", null);
  const { data: reservado } = await q.select("id");
  if (!reservado?.length) return "Ya se está comprobando.";

  try {
    let mensaje: string;
    let actual: Sorteo = s;
    if (s.fuente === "manual") {
      await calcularNumeros(await numerosSinPremio(), s);
      mensaje = "Resultados cargados a mano: números nuevos calculados.";
    } else {
      // 1º El Español (trae la pedrea completa). Si falla, El País.
      let r: { actual: Sorteo; mensaje: string };
      try {
        r = await consultarElEspanol(s);
      } catch (e1: any) {
        try {
          r = await consultarElPais(s);
        } catch (e2: any) {
          throw new Error(`No se pudieron leer los resultados. El Español: ${e1?.message ?? e1}. El País: ${e2?.message ?? e2}`);
        }
      }
      actual = r.actual;
      mensaje = r.mensaje;
    }
    if (hayResultados(actual) && actual.fuente === "elpais" && !actual.avisos_at) {
      // En segundo plano, para que nadie espere a que salgan todos los correos.
      after(() => enviarAvisos().catch(() => null));
      mensaje += " Enviando los avisos a todos.";
    } else if (hayResultados(actual) && !actual.avisos_at) {
      mensaje += " Revisa los premios y pulsa «Enviar avisos a todos».";
    }
    await db().from("sorteos").update({ actualizado_at: new Date().toISOString(), comprobando_desde: null }).eq("id", SORTEO_ID);
    return mensaje;
  } catch (err: any) {
    const texto = String(err?.message ?? err).slice(0, 300);
    await db().from("sorteos").update({ ultimo_error: texto, comprobando_desde: null, actualizado_at: new Date().toISOString() }).eq("id", SORTEO_ID);
    return `Error: ${texto}`;
  }
}

async function consultarElEspanol(s: Sorteo): Promise<{ actual: Sorteo; mensaje: string }> {
  const { resultados, completo, algo } = await datosElEspanol();
  const estado: Sorteo["estado"] = completo ? "terminado" : algo ? "en_curso" : "pendiente";
  const primeraVez = completo && (s.estado !== "terminado" || s.fuente !== "elespanol");
  // Mientras el sorteo sigue, guardamos solo los premios grandes (la pedrea va saliendo).
  const guardar = completo ? resultados : { ...resultados, pedrea: undefined };
  const actual: Sorteo = { ...s, estado, fuente: "elespanol", resultados: guardar };
  await db().from("sorteos").update({ estado, fuente: "elespanol", resultados: guardar, ultimo_error: null }).eq("id", SORTEO_ID);
  if (!completo) {
    const faltan = algo ? ` (pedrea: ${resultados.pedrea.length} de ${PEDREA_COMPLETA})` : "";
    return { actual, mensaje: algo ? `El sorteo está en curso${faltan}.` : "El sorteo todavía no ha empezado." };
  }
  if (primeraVez) await db().from("premios").delete().eq("sorteo", SORTEO_ID);
  await calcularNumeros(await numerosSinPremio(primeraVez), actual);
  return { actual, mensaje: "Sorteo terminado: premios calculados con los datos de El Español." };
}

async function consultarElPais(s: Sorteo): Promise<{ actual: Sorteo; mensaje: string }> {
  const e = await estadoSorteo();
  // Datos anteriores al día del sorteo = resultados de otro año: se ignoran.
  if (e.timestamp !== null && e.timestamp * 1000 < Date.parse(`${SORTEO_FECHA}T00:00:00Z`)) {
    e.status = 0;
    e.numeros = {};
  }
  const n = e.numeros;
  const resultados = {
    primero: n[1], segundo: n[2], tercero: n[3],
    cuartos: [n[4], n[5]].filter(Boolean),
    quintos: [6, 7, 8, 9, 10, 11, 12, 13].map((k) => n[k]).filter(Boolean),
  };
  const estado: Sorteo["estado"] = e.status >= 3 ? "oficial" : e.status === 2 ? "terminado" : e.status === 1 ? "en_curso" : "pendiente";
  const cambiaAOficial = estado === "oficial" && s.estado !== "oficial";
  const actual: Sorteo = { ...s, estado, fuente: "elpais", resultados };
  await db().from("sorteos").update({ estado, fuente: "elpais", resultados, ultimo_error: null }).eq("id", SORTEO_ID);
  if (!hayResultados(actual)) {
    return { actual, mensaje: estado === "en_curso" ? "El sorteo está en curso." : "El sorteo todavía no ha empezado." };
  }
  // Al pasar a lista oficial se recalculan todos por si algo cambió.
  await calcularNumeros(await numerosSinPremio(cambiaAOficial), actual);
  return { actual, mensaje: estado === "oficial" ? "Resultados oficiales comprobados." : "Sorteo terminado: resultados provisionales comprobados." };
}

/** Resumen de una persona, para el aviso. */
async function resumenes() {
  const [parts, premios] = await Promise.all([todasLasParticipaciones(), premiosGuardados()]);
  const porPersona = new Map<string, LineaResumen[]>();
  for (const p of parts) {
    const pd = premios.get(p.numero) ?? 0;
    const linea = { numero: p.numero, origen: p.origen, jugado: Number(p.jugado), premio: premioParticipacion(Number(p.jugado), pd) };
    porPersona.set(p.user_id, [...(porPersona.get(p.user_id) ?? []), linea]);
  }
  return porPersona;
}

async function avisarA(userId: string, lineas: LineaResumen[]) {
  const errores: string[] = [];
  let pushes = 0;
  const { data: u } = await db().auth.admin.getUserById(userId);
  const email = u?.user?.email;
  if (email) {
    try { await enviarEmail(email, lineas); } catch (e: any) { errores.push(`email: ${e.message}`); }
  }
  const { data: subs } = await db().from("push_subs").select("endpoint, sub").eq("user_id", userId);
  const { titulo, cuerpo } = textoAviso(lineas);
  for (const s of subs ?? []) {
    try {
      const vivo = await enviarPush(s.sub as any, titulo, cuerpo);
      if (vivo) pushes++;
      else await db().from("push_subs").delete().eq("endpoint", s.endpoint);
    } catch (e: any) { errores.push(`push: ${e.message}`); }
  }
  return { errores, pushes, email };
}

/** Envía a cada persona su resumen. Solo una vez por sorteo. */
export async function enviarAvisos(): Promise<string> {
  const s = await leerSorteo();
  if (!hayResultados(s)) return "Todavía no hay resultados.";
  if (s.avisos_at) return "Los avisos ya se habían enviado.";
  await db().from("sorteos").update({ avisos_at: new Date().toISOString() }).eq("id", SORTEO_ID);
  const porPersona = await resumenes();
  let ok = 0;
  const fallos: string[] = [];
  const cola = [...porPersona];
  // De 5 en 5 a la vez, para que dé tiempo con grupos grandes.
  for (let i = 0; i < cola.length; i += 5) {
    const res = await Promise.all(cola.slice(i, i + 5).map(([userId, lineas]) => avisarA(userId, lineas)));
    res.forEach(({ errores }) => { if (errores.length) fallos.push(...errores); else ok++; });
  }
  return `Avisos enviados a ${ok} de ${porPersona.size} personas.${fallos.length ? ` Fallos: ${fallos.slice(0, 3).join(" · ")}` : ""}`;
}

/** Aviso de prueba solo para quien lo pide (administración). */
export async function avisoDePrueba(userId: string): Promise<string> {
  const lineas = (await resumenes()).get(userId);
  if (!lineas?.length) return "Añade alguna participación para probar el aviso.";
  const { errores, pushes, email } = await avisarA(userId, lineas);
  if (errores.length) return `Ha fallado: ${errores.join(" · ")}`;
  const moviles = pushes === 0
    ? "No hay ningún dispositivo con notificaciones activadas en tu cuenta: actívalas en la sección «Avisos» de la página principal."
    : `Notificación enviada a ${pushes} dispositivo${pushes > 1 ? "s" : ""}.`;
  return `Email enviado a ${email}. ${moviles}`;
}

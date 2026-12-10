import { supabaseServidor, supabaseServicio } from "@/lib/supabase/server";
import { SORTEO_ID, SORTEO_NOMBRE, SORTEO_FECHA, esAdmin, sorteoEmpezado } from "@/lib/config";
import { comprobar, leerSorteo, hayResultados, desglose, calcularNumeros } from "@/lib/comprobar";
import { premioParticipacion } from "@/lib/premios";
import Entrar from "./entrar";
import Panel, { type Fila } from "./panel";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Inicio() {
  const sb = await supabaseServidor();
  const { data: { user } } = await sb.auth.getUser();

  if (!user) {
    const fecha = new Date(`${SORTEO_FECHA}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
    return (
      <main className="portada">
        <img src="/icon.svg" alt="" width={72} height={72} />
        <h1>Lotería compartida</h1>
        <p className="sub">{SORTEO_NOMBRE} · {fecha}</p>
        <ul className="pasos">
          <li><b>1</b><span>Apunta tus décimos y participaciones, o hazles una foto.</span></li>
          <li><b>2</b><span>Cada uno ve solo lo suyo: nadie más ve tus números.</span></li>
          <li><b>3</b><span>Después del sorteo comprobamos todo y te avisamos de lo que te ha tocado.</span></li>
        </ul>
        <Entrar />
        <p className="pie">Para cobrar, la referencia es siempre la lista oficial de Loterías y el décimo original.</p>
      </main>
    );
  }

  // El día del sorteo, cada visita sirve también para comprobar (como mucho cada 3 minutos).
  let sorteo = await leerSorteo();
  if (sorteoEmpezado() && !(sorteo.estado === "oficial" && sorteo.avisos_at)) {
    await comprobar().catch(() => null);
    sorteo = await leerSorteo();
  }

  const { data: parts } = await sb
    .from("participaciones")
    .select("id, numero, jugado, jugado_texto, origen")
    .eq("sorteo", SORTEO_ID)
    .order("created_at");

  const numeros = [...new Set((parts ?? []).map((p) => p.numero))];
  let premios = new Map<string, number>();
  if (hayResultados(sorteo) && numeros.length) {
    const leer = async () => {
      const { data } = await supabaseServicio().from("premios").select("numero, premio_decimo").eq("sorteo", SORTEO_ID).in("numero", numeros);
      return new Map((data ?? []).map((p) => [p.numero, Number(p.premio_decimo)]));
    };
    premios = await leer();
    const faltan = numeros.filter((n) => !premios.has(n));
    if (faltan.length) {
      await calcularNumeros(faltan, sorteo).catch(() => null);
      premios = await leer();
    }
  }

  const filas: Fila[] = (parts ?? []).map((p) => {
    const pd = premios.get(p.numero);
    return {
      id: p.id,
      numero: p.numero,
      jugado: Number(p.jugado),
      jugadoTexto: p.jugado_texto,
      origen: p.origen,
      premio: pd === undefined ? null : premioParticipacion(Number(p.jugado), pd),
      conceptos: pd === undefined ? [] : desglose(p.numero, pd, sorteo).map((c) => c.concepto),
    };
  });

  return (
    <Panel
      email={user.email ?? ""}
      admin={esAdmin(user.email)}
      filas={filas}
      sorteo={{ nombre: SORTEO_NOMBRE, estado: sorteo.estado, resultados: sorteo.resultados, actualizado: sorteo.actualizado_at }}
      vapid={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? null}
    />
  );
}

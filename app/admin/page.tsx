import { redirect } from "next/navigation";
import { supabaseServidor, supabaseServicio } from "@/lib/supabase/server";
import { SORTEO_ID, SORTEO_NOMBRE, esAdmin } from "@/lib/config";
import { leerSorteo } from "@/lib/comprobar";
import PanelAdmin from "./panel-admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function Admin() {
  const sb = await supabaseServidor();
  const { data: { user } } = await sb.auth.getUser();
  if (!user || !esAdmin(user.email)) redirect("/");

  const db = supabaseServicio();
  const sorteo = await leerSorteo();
  const { count: participaciones } = await db.from("participaciones").select("id", { count: "exact", head: true }).eq("sorteo", SORTEO_ID);
  const { data: usuarios } = await db.auth.admin.listUsers({ perPage: 1000 });
  const { count: conPremio } = await db.from("premios").select("numero", { count: "exact", head: true }).eq("sorteo", SORTEO_ID).gt("premio_decimo", 0);

  return (
    <main className="admin">
      <header className="cabecera">
        <div className="marca"><img src="/icon.svg" alt="" /><span>Administración</span></div>
        <nav className="enlaces"><a href="/">Volver</a></nav>
      </header>
      <section className="tarjeta">
        <h2 style={{ marginBottom: 8 }}>{SORTEO_NOMBRE}</h2>
        <p>Personas registradas: <b>{usuarios?.users.length ?? 0}</b> · Participaciones: <b>{participaciones ?? 0}</b></p>
        <p>Estado: <b>{sorteo.estado}</b>{sorteo.fuente ? ` (fuente: ${sorteo.fuente === "manual" ? "cargado a mano" : sorteo.fuente === "elespanol" ? "El Español automático" : "El País automático"})` : ""}</p>
        <p>Números distintos con premio: <b>{conPremio ?? 0}</b></p>
        <p>Avisos: <b>{sorteo.avisos_at ? `enviados el ${new Date(sorteo.avisos_at).toLocaleString("es-ES")}` : "sin enviar"}</b></p>
        {sorteo.actualizado_at && <p>Última comprobación: {new Date(sorteo.actualizado_at).toLocaleString("es-ES")}</p>}
        {sorteo.ultimo_error && <p className="mensaje mal">Último error: {sorteo.ultimo_error}</p>}
        {(sorteo.estado === "terminado" || sorteo.estado === "oficial") && !sorteo.avisos_at && (
          <p className="mensaje ok">Ya hay resultados. Revisa tus números en la página principal y, si están bien, pulsa «Enviar avisos a todos».</p>
        )}
        {sorteo.resultados?.primero && (
          <p className="ayuda" style={{ marginTop: 6 }}>
            1º {sorteo.resultados.primero} · 2º {sorteo.resultados.segundo} · 3º {sorteo.resultados.tercero} · 4º {sorteo.resultados.cuartos?.join(", ")} · 5º {sorteo.resultados.quintos?.join(", ")}
            {sorteo.resultados.pedrea ? ` · pedrea: ${sorteo.resultados.pedrea.length} números` : ""}
          </p>
        )}
      </section>
      <PanelAdmin avisosEnviados={!!sorteo.avisos_at} />
    </main>
  );
}

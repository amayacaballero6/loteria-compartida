"use client";
import { useActionState, useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";
import { anadirParticipacion, borrarParticipacion, editarParticipacion, type Respuesta } from "./actions";
import Foto from "./foto";
import Avisos from "./avisos";

export type Fila = {
  id: string;
  numero: string;
  jugado: number;
  jugadoTexto: string | null;
  origen: string | null;
  premio: number | null; // null = aún sin comprobar
  conceptos: string[];
};

type InfoSorteo = {
  nombre: string;
  estado: string;
  resultados: { primero?: string; segundo?: string; tercero?: string } | null;
  actualizado: string | null;
};

const euros = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function Panel({ email, admin, filas, sorteo, vapid }: {
  email: string; admin: boolean; filas: Fila[]; sorteo: InfoSorteo; vapid: string | null;
}) {
  const router = useRouter();
  const jugadoTotal = filas.reduce((s, f) => s + f.jugado, 0);
  const comprobado = sorteo.estado === "terminado" || sorteo.estado === "oficial";
  const ganado = filas.reduce((s, f) => s + (f.premio ?? 0), 0);

  // Mientras el sorteo está en curso, la página se refresca sola cada 3 minutos.
  useEffect(() => {
    if (sorteo.estado !== "en_curso" && !(sorteo.estado === "terminado")) return;
    const t = setInterval(() => router.refresh(), 180_000);
    return () => clearInterval(t);
  }, [sorteo.estado, router]);

  async function salir() {
    await supabaseNavegador().auth.signOut();
    router.refresh();
  }

  return (
    <main>
      <header className="cabecera">
        <div className="marca"><img src="/icon.svg" alt="" /><span>Lotería compartida</span></div>
        <nav className="enlaces">
          {admin && <a href="/admin">Administrar</a>}
          <button onClick={salir} title={email}>Salir</button>
        </nav>
      </header>

      <Estado sorteo={sorteo} comprobado={comprobado} ganado={ganado} hayFilas={filas.length > 0} />

      <section className="decimo">
        <div className="resumen">
          <div className="cifra"><small>Participaciones</small><strong>{filas.length}</strong></div>
          <div className={`cifra ${comprobado ? "premio" : ""}`}>
            <small>{comprobado ? "Has ganado" : "Juegas en total"}</small>
            <strong>{euros(comprobado ? ganado : jugadoTotal)}</strong>
          </div>
        </div>
      </section>

      <NuevaParticipacion />

      {filas.length > 0 && (
        <section className="tarjeta">
          <h2 style={{ marginBottom: 6 }}>Mis números</h2>
          <ul className="lista">
            {filas.map((f) => <Item key={f.id} f={f} comprobado={comprobado} />)}
          </ul>
        </section>
      )}

      <Avisos vapid={vapid} />

      <p className="pie">
        Has entrado como {email}.{" "}
        {sorteo.actualizado && `Última comprobación: ${new Date(sorteo.actualizado).toLocaleString("es-ES", { dateStyle: "short", timeStyle: "short" })}. `}
        Para cobrar, la referencia es siempre la lista oficial de Loterías y el décimo original.
      </p>
    </main>
  );
}

function Estado({ sorteo, comprobado, ganado, hayFilas }: { sorteo: InfoSorteo; comprobado: boolean; ganado: number; hayFilas: boolean }) {
  const r = sorteo.resultados;
  if (sorteo.estado === "en_curso") {
    return (
      <div className="estado curso">
        <b>El sorteo está en marcha.</b>{" "}
        {r?.primero ? `El Gordo es el ${r.primero}. ` : "Todavía no ha salido el Gordo. "}
        Cuando termine comprobaremos tus números y te avisaremos.
      </div>
    );
  }
  if (comprobado && hayFilas) {
    const provisional = sorteo.estado !== "oficial" ? " (resultados provisionales)" : "";
    return ganado > 0 ? (
      <div className="estado ganado">
        <h2>¡Te ha tocado {euros(ganado)}!</h2>
        <p>Abajo tienes el detalle de cada número{provisional}. El Gordo: {r?.primero}.</p>
      </div>
    ) : (
      <div className="estado nada">
        <b>Esta vez no ha tocado.</b> Hemos comprobado todos tus números{provisional}. El Gordo ha sido el {r?.primero}.
      </div>
    );
  }
  if (comprobado) {
    return <div className="estado nada">El sorteo ya se ha celebrado. El Gordo ha sido el <b>{r?.primero}</b>.</div>;
  }
  return (
    <div className="estado espera">
      Apunta aquí tus décimos y participaciones. <b>Solo tú los ves.</b> El día del sorteo los comprobamos todos y te avisamos.
    </div>
  );
}

function NuevaParticipacion() {
  const [estado, accion, enviando] = useActionState<Respuesta | null, FormData>(anadirParticipacion, null);
  const [numero, setNumero] = useState("");
  const [jugado, setJugado] = useState("");
  const [origen, setOrigen] = useState("");

  useEffect(() => {
    if (estado?.ok) { setNumero(""); setJugado(""); setOrigen(""); }
  }, [estado]);

  return (
    <section className="tarjeta">
      <h2 style={{ marginBottom: 12 }}>Añadir un número</h2>
      <Foto onLeido={(n, j) => { if (n) setNumero(n); if (j) setJugado(j); }} />
      <form action={accion} style={{ marginTop: 14 }}>
        <div className="fila-form">
          <div>
            <label htmlFor="numero">Número</label>
            <input id="numero" name="numero" inputMode="numeric" maxLength={5} className="campo-numero" placeholder="00000"
              value={numero} onChange={(e) => setNumero(e.target.value.replace(/\D/g, "").slice(0, 5))} required />
          </div>
          <div>
            <label htmlFor="jugado">Cuánto juegas (€)</label>
            <input id="jugado" name="jugado" type="text" inputMode="text" autoComplete="off" placeholder="20" value={jugado} onChange={(e) => setJugado(e.target.value)} required />
          </div>
        </div>
        <p className="ayuda" style={{ marginBottom: 10 }}>
          Un décimo entero son 20 €. Si lo compartes, pon tu parte: «10», «4,40» o incluso «20/7» si sois siete.
        </p>
        <label htmlFor="origen">De dónde viene (opcional)</label>
        <input id="origen" name="origen" maxLength={80} placeholder="Peña del trabajo, el bar de abajo, mi hermana…" value={origen} onChange={(e) => setOrigen(e.target.value)} />
        <button className="boton ancho" style={{ marginTop: 14 }} disabled={enviando}>{enviando ? "Guardando…" : "Guardar"}</button>
        {estado && <p className={`mensaje ${estado.ok ? "ok" : "mal"}`}>{estado.mensaje}</p>}
      </form>
    </section>
  );
}

function Item({ f, comprobado }: { f: Fila; comprobado: boolean }) {
  const [editando, setEditando] = useState(false);
  const [pendiente, start] = useTransition();
  const [msg, setMsg] = useState<Respuesta | null>(null);

  if (editando) {
    return (
      <li className="item" style={{ display: "block" }}>
        <form action={(fd) => start(async () => {
          const r = await editarParticipacion(f.id, fd);
          setMsg(r);
          if (r.ok) setEditando(false);
        })}>
          <div className="fila-form">
            <input name="numero" defaultValue={f.numero} inputMode="numeric" maxLength={5} className="campo-numero" aria-label="Número" />
            <input name="jugado" defaultValue={f.jugadoTexto ?? String(f.jugado).replace(".", ",")} type="text" inputMode="text" autoComplete="off" aria-label="Cuánto juegas" />
          </div>
          <input name="origen" defaultValue={f.origen ?? ""} maxLength={80} placeholder="De dónde viene" aria-label="De dónde viene" />
          <div className="botones" style={{ marginTop: 10 }}>
            <button className="boton" disabled={pendiente}>Guardar</button>
            <button type="button" className="boton sec" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
          {msg && !msg.ok && <p className="mensaje mal">{msg.mensaje}</p>}
        </form>
      </li>
    );
  }

  return (
    <li className="item" style={{ opacity: pendiente ? 0.5 : 1 }}>
      <span className="num">{f.numero}</span>
      <span className="info">
        Juegas <b>{euros(f.jugado)}</b>{f.origen ? ` · ${f.origen}` : ""}
      </span>
      {comprobado && f.premio !== null ? (
        <span className={`gana ${f.premio > 0 ? "si" : "no"}`}>{f.premio > 0 ? euros(f.premio) : "Sin premio"}</span>
      ) : (
        <span className="gana no">{comprobado ? "Comprobando…" : ""}</span>
      )}
      {f.conceptos.length > 0 && <span className="conceptos">{f.conceptos.join(" + ")}</span>}
      <span className="acciones">
        <button onClick={() => setEditando(true)}>Cambiar</button>
        <button onClick={() => {
          if (confirm(`¿Borrar el ${f.numero}?`)) start(async () => { setMsg(await borrarParticipacion(f.id)); });
        }}>Borrar</button>
      </span>
    </li>
  );
}

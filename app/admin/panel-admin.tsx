"use client";
import { useActionState, useState, useTransition } from "react";
import {
  comprobarAhora, enviarAvisosAhora, enviarAvisoPrueba, probarConexion, reiniciarResultados, importarManual, type Respuesta,
} from "../actions";

const PRUEBA_2025 = {
  primero: "79432", segundo: "70048", tercero: "90693", cuartos: "78477 25508",
  quintos: "23112 60649 77715 25412 61366 94273 41716 18669",
  pedrea: "(solo unos pocos de 2025, para probar) 79445 79476 88952 25041 17000 69567",
};

export default function PanelAdmin({ avisosEnviados }: { avisosEnviados: boolean }) {
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState<Respuesta | null>(null);
  const [imp, importar, importando] = useActionState<Respuesta | null, FormData>(importarManual, null);
  const [valores, setValores] = useState({ primero: "", segundo: "", tercero: "", cuartos: "", quintos: "", pedrea: "" });

  const boton = (texto: string, fn: () => Promise<Respuesta>, confirmar?: string, sec = true) => (
    <button className={`boton ${sec ? "sec" : ""}`} disabled={pend}
      onClick={() => { if (!confirmar || confirm(confirmar)) start(async () => setMsg(await fn())); }}>
      {texto}
    </button>
  );

  const campo = (k: keyof typeof valores, etiqueta: string, area = false) => (
    <div>
      <label htmlFor={k}>{etiqueta}</label>
      {area ? (
        <textarea id={k} name={k} rows={6} value={valores[k]} onChange={(e) => setValores({ ...valores, [k]: e.target.value })}
          placeholder="Pega aquí la lista completa de la pedrea, tal cual (de la web de Loterías o de un periódico)." />
      ) : (
        <input id={k} name={k} value={valores[k]} onChange={(e) => setValores({ ...valores, [k]: e.target.value })} />
      )}
    </div>
  );

  return (
    <>
      <section className="tarjeta">
        <h2 style={{ marginBottom: 10 }}>Comprobación automática</h2>
        <p className="ayuda" style={{ marginBottom: 12 }}>
          El día del sorteo la web pregunta sola a El País cada pocos minutos y, al terminar, manda los avisos.
          Puedes probar ahora si la conexión responde.
        </p>
        <div className="botones">
          {boton("Probar conexión", probarConexion)}
          {boton("Comprobar ahora", comprobarAhora)}
          {boton("Enviarme un aviso de prueba", enviarAvisoPrueba)}
        </div>
        {msg && <pre className={msg.ok ? "" : "mensaje mal"} style={{ marginTop: 12 }}>{msg.mensaje}</pre>}
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 10 }}>Cargar resultados a mano</h2>
        <p className="ayuda" style={{ marginBottom: 12 }}>
          Si la comprobación automática falla, pega aquí los premios. La web calcula el resto (aproximaciones, centenas,
          terminaciones y reintegro). Los avisos no se envían hasta que pulses «Enviar avisos».
        </p>
        <form action={importar} className="grid">
          {campo("primero", "1º premio (El Gordo)")}
          {campo("segundo", "2º premio")}
          {campo("tercero", "3º premio")}
          {campo("cuartos", "Los 2 cuartos premios")}
          {campo("quintos", "Los 8 quintos premios")}
          {campo("pedrea", "Pedrea (1.794 números)", true)}
          <div className="botones">
            <button className="boton" disabled={importando}>{importando ? "Calculando…" : "Guardar y calcular"}</button>
            <button type="button" className="boton sec" onClick={() => setValores(PRUEBA_2025)}>Rellenar con 2025 (prueba)</button>
          </div>
        </form>
        {imp && <pre className={imp.ok ? "" : "mensaje mal"} style={{ marginTop: 12 }}>{imp.mensaje}</pre>}
      </section>

      <section className="tarjeta">
        <h2 style={{ marginBottom: 10 }}>Avisos y limpieza</h2>
        <div className="botones">
          {boton(avisosEnviados ? "Avisos ya enviados" : "Enviar avisos a todos", enviarAvisosAhora,
            "Se mandará un email (y notificación) a cada persona con sus premios. ¿Seguro?", false)}
          {boton("Borrar resultados", reiniciarResultados,
            "Se borran los resultados y premios calculados (no las participaciones). Úsalo tras una prueba. ¿Seguro?")}
        </div>
      </section>
    </>
  );
}

"use client";
import { useEffect, useState } from "react";
import { guardarPush } from "./actions";

function claveABytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

// Botón para activar las notificaciones en este móvil u ordenador.
export default function Avisos({ vapid }: { vapid: string | null }) {
  const [estado, setEstado] = useState<"cargando" | "no-soportado" | "ios-instalar" | "activo" | "inactivo" | "bloqueado">("cargando");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
      const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !vapid) {
        setEstado(ios && !instalada ? "ios-instalar" : "no-soportado");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const sub = await reg.pushManager.getSubscription();
      setEstado(sub ? "activo" : "inactivo");
      if (sub) guardarPush(sub.toJSON() as any); // por si cambió
    })().catch(() => setEstado("no-soportado"));
  }, [vapid]);

  async function activar() {
    setMsg(null);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveABytes(vapid!) });
      const r = await guardarPush(sub.toJSON() as any);
      setMsg(r.mensaje);
      if (r.ok) setEstado("activo");
    } catch {
      setMsg("No se han podido activar los avisos en este dispositivo.");
    }
  }

  if (estado === "cargando") return null;
  return (
    <section className="tarjeta">
      <h2 style={{ marginBottom: 6 }}>Avisos</h2>
      <p className="ayuda" style={{ marginBottom: 10 }}>Después del sorteo te mandamos un email con lo que te ha tocado.</p>
      {estado === "activo" && <p>🔔 También recibirás una notificación en este dispositivo.</p>}
      {estado === "inactivo" && <button className="boton sec ancho" onClick={activar}>🔔 Avisarme también con una notificación</button>}
      {estado === "bloqueado" && <p className="ayuda">Las notificaciones están bloqueadas para esta web. Puedes permitirlas en los ajustes del navegador.</p>}
      {estado === "ios-instalar" && (
        <p className="ayuda">En iPhone, para recibir notificaciones, primero añade esta web a la pantalla de inicio: botón Compartir → «Añadir a pantalla de inicio». Después ábrela desde ahí.</p>
      )}
      {estado === "no-soportado" && <p className="ayuda">Este navegador no admite notificaciones; te llegará el email igualmente.</p>}
      {msg && <p className="mensaje ok">{msg}</p>}
    </section>
  );
}

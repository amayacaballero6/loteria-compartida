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
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
    const soporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!vapid;
    if (!soporta) {
      setEstado(ios && !instalada ? "ios-instalar" : "no-soportado");
      return;
    }
    if (Notification.permission === "denied") {
      setEstado("bloqueado");
      return;
    }
    // Si el móvil tarda en responder, mostramos el botón igualmente.
    const t = setTimeout(() => setEstado((e) => (e === "cargando" ? "inactivo" : e)), 4000);
    (async () => {
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setEstado(sub ? "activo" : "inactivo");
      if (sub) guardarPush(sub.toJSON() as any); // por si cambió
    })()
      .catch(() => setEstado("inactivo"))
      .finally(() => clearTimeout(t));
    return () => clearTimeout(t);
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

  return (
    <section className="tarjeta">
      <h2 style={{ marginBottom: 6 }}>Avisos</h2>
      <p className="ayuda" style={{ marginBottom: 10 }}>Después del sorteo te mandamos un email con lo que te ha tocado.</p>
      {estado === "cargando" && <p className="ayuda">Comprobando este dispositivo…</p>}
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

import "server-only";
import nodemailer from "nodemailer";
import webpush from "web-push";
import { SITE_URL, SORTEO_NOMBRE } from "./config";

export type LineaResumen = { numero: string; origen: string | null; jugado: number; premio: number };

const euros = (n: number) =>
  n.toLocaleString("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

function escapar(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function textoAviso(lineas: LineaResumen[]) {
  const total = lineas.reduce((s, l) => s + l.premio, 0);
  const titulo = total > 0 ? `¡Te ha tocado ${euros(total)}! 🎉` : "Esta vez no ha tocado";
  const cuerpo =
    total > 0
      ? `Entre tus ${lineas.length} participaciones has ganado ${euros(total)}.`
      : `Hemos comprobado tus ${lineas.length} participaciones y ninguna tiene premio. ¡Salud, que es lo importante!`;
  return { total, titulo, cuerpo };
}

let transporte: nodemailer.Transporter | null = null;
function smtp() {
  if (!process.env.SMTP_HOST) return null;
  transporte ??= nodemailer.createTransport({
    pool: true,
    maxConnections: 3,
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 465),
    secure: Number(process.env.SMTP_PORT ?? 465) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transporte;
}

export async function enviarEmail(email: string, lineas: LineaResumen[]) {
  const t = smtp();
  if (!t) throw new Error("Falta configurar el correo (SMTP_HOST)");
  const { titulo, cuerpo } = textoAviso(lineas);
  const filas = lineas
    .map(
      (l) => `<tr>
        <td style="padding:6px 10px;font-family:monospace;font-size:16px">${l.numero}</td>
        <td style="padding:6px 10px">${escapar(l.origen ?? "")}</td>
        <td style="padding:6px 10px;text-align:right">${euros(l.jugado)}</td>
        <td style="padding:6px 10px;text-align:right;font-weight:${l.premio > 0 ? 700 : 400}">${euros(l.premio)}</td>
      </tr>`,
    )
    .join("");
  await t.sendMail({
    from: process.env.EMAIL_FROM ?? process.env.SMTP_USER,
    to: email,
    subject: `${SORTEO_NOMBRE}: ${titulo}`,
    text: `${titulo}\n\n${cuerpo}\n\n${lineas
      .map((l) => `${l.numero} ${l.origen ?? ""} · jugado ${euros(l.jugado)} · premio ${euros(l.premio)}`)
      .join("\n")}\n\nMás detalles: ${SITE_URL}\n\nCobra siempre con el décimo o la participación original.`,
    html: `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#2b1d14">
      <h2 style="color:#a3122a">${titulo}</h2>
      <p>${cuerpo}</p>
      <table style="border-collapse:collapse;width:100%;background:#fffaf0;border-radius:8px">
        <tr style="text-align:left;color:#7a6a5a;font-size:13px">
          <th style="padding:6px 10px">Número</th><th style="padding:6px 10px">Origen</th>
          <th style="padding:6px 10px;text-align:right">Juegas</th><th style="padding:6px 10px;text-align:right">Premio</th>
        </tr>${filas}
      </table>
      <p><a href="${SITE_URL}" style="color:#a3122a">Ver el detalle en la web</a></p>
      <p style="font-size:12px;color:#7a6a5a">Resultados comprobados automáticamente. Para cobrar, la referencia es siempre la lista oficial de Loterías y el décimo o participación original.</p>
    </div>`,
  });
}

let vapidListo = false;
function vapid() {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  if (!vapidListo) {
    webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? `mailto:${process.env.SMTP_USER}`, pub, priv);
    vapidListo = true;
  }
  return true;
}

/** Envía una notificación. Devuelve false si la suscripción ya no existe (hay que borrarla). */
export async function enviarPush(sub: webpush.PushSubscription, titulo: string, cuerpo: string) {
  if (!vapid()) throw new Error("Faltan las claves VAPID");
  try {
    await webpush.sendNotification(sub, JSON.stringify({ title: titulo, body: cuerpo, url: SITE_URL }), { TTL: 86400 });
    return true;
  } catch (e: any) {
    if (e?.statusCode === 404 || e?.statusCode === 410) return false;
    throw e;
  }
}

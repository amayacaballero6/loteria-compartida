// Ajustes generales. Para el sorteo de otro año basta con cambiar SORTEO_ID y
// SORTEO_FECHA en las variables de entorno de Vercel.
export const SORTEO_ID = process.env.NEXT_PUBLIC_SORTEO_ID ?? "navidad-2026";
export const SORTEO_FECHA = process.env.NEXT_PUBLIC_SORTEO_FECHA ?? "2026-12-22";
export const SORTEO_NOMBRE = process.env.NEXT_PUBLIC_SORTEO_NOMBRE ?? "Lotería de Navidad 2026";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export function esAdmin(email?: string | null): boolean {
  if (!email) return false;
  const lista = (process.env.ADMIN_EMAILS ?? "")
    .split(/[,;\s]+/)
    .map((s) => s.replace(/["'<>]/g, "").trim().toLowerCase())
    .filter(Boolean);
  return lista.includes(email.trim().toLowerCase());
}

/** El sorteo empieza a las 9:00 (hora de Madrid). A partir de ahí la web comprueba sola. */
export function sorteoEmpezado(ahora = new Date()): boolean {
  const inicio = new Date(`${SORTEO_FECHA}T08:00:00Z`); // 9:00 en Madrid (invierno)
  return ahora >= inicio;
}

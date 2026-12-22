import "server-only";
import { SORTEO_ID } from "./config";
import { parsearElEspanol, type DatosElEspanol } from "./elespanol-parser";

// Fuente automática principal: el servicio de datos del buscador de El Español.
// Trae los premios grandes y la lista completa de la pedrea ("minor"), así que
// la web calcula el resto con su propio motor (lib/premios.ts).
// Comprobado con el sorteo de 2025: 1.794 números de pedrea y los mismos premios
// que la lista oficial.

const PLANTILLA =
  process.env.ELESPANOL_URL ?? "https://www.elespanol.com/services/lottery/data/{YEAR}/principal-prices/";

export { PEDREA_COMPLETA } from "./elespanol-parser";

export type { DatosElEspanol } from "./elespanol-parser";

export async function datosElEspanol(): Promise<DatosElEspanol> {
  const url = PLANTILLA.replace("{YEAR}", SORTEO_ID.replace("-", "_"));
  const res = await fetch(url, {
    cache: "no-store",
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; loteria-compartida/1.0; uso familiar)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`El Español respondió ${res.status}`);
  return parsearElEspanol(await res.json());
}

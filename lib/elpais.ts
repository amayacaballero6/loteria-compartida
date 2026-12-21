import "server-only";

// Fuente automática: la API pública de El País para la Lotería de Navidad.
//   ?s=1           → estado del sorteo y números principales
//   ?n=NUMERO      → premio de ese número (por décimo de 20 €)
// Las respuestas vienen como `info={...}` o `busqueda={...}`.
// El País pide avisar si se hacen muchas peticiones; esta web pregunta una vez
// por número distinto y guarda el resultado.

const BASE = process.env.ELPAIS_API_URL ?? "https://api.elpais.com/ws/LoteriaNavidadPremiados";

export type EstadoElPais = {
  status: number; // 0 sin empezar · 1 en curso · 2 terminado (provisional) · 3/4 lista oficial
  numeros: Record<number, string>; // numero1 … numero13 que ya hayan salido
  timestamp: number | null; // segundos; momento de la última actualización
};

function parsear(texto: string): any {
  const i = texto.indexOf("=");
  const json = (i >= 0 && texto.trimStart()[0] !== "{" ? texto.slice(i + 1) : texto).trim();
  return JSON.parse(json.replace(/;\s*$/, ""));
}

async function pedir(query: string): Promise<any> {
  const res = await fetch(`${BASE}?${query}`, {
    cache: "no-store",
    headers: { "User-Agent": "loteria-compartida (uso familiar)" },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`El País respondió ${res.status}`);
  return parsear(await res.text());
}

export async function estadoSorteo(): Promise<EstadoElPais> {
  const d = await pedir("s=1");
  // Si El País no responde como se espera, que se vea como error en Administrar
  // (en vez de quedarse en «pendiente» sin avisar).
  if ((d.error !== undefined && Number(d.error) !== 0) || d.status === undefined) {
    throw new Error(`El País no está dando los resultados (respuesta: ${JSON.stringify(d).slice(0, 80)}). Usa «Cargar resultados a mano».`);
  }
  const numeros: Record<number, string> = {};
  for (let k = 1; k <= 13; k++) {
    const v = d[`numero${k}`];
    if (v !== undefined && v !== null && Number(v) >= 0) numeros[k] = String(v).padStart(5, "0");
  }
  const ts = Number(d.timestamp);
  return { status: Number(d.status ?? 0), numeros, timestamp: Number.isFinite(ts) && ts > 0 ? ts : null };
}

export async function premioDeNumero(numero: string): Promise<number> {
  const d = await pedir(`n=${parseInt(numero, 10)}`);
  if (d.error && Number(d.error) !== 0) throw new Error(`El País no pudo comprobar ${numero}`);
  return Number(d.premio ?? 0);
}

/** Devuelve la respuesta en bruto, para la pantalla de administración. */
export async function probarConexion(): Promise<string> {
  const res = await fetch(`${BASE}?s=1`, { cache: "no-store", signal: AbortSignal.timeout(10000) });
  return `HTTP ${res.status}: ${(await res.text()).slice(0, 600)}`;
}

// Lectura del JSON de El Español (sin dependencias de servidor, para poder probarla).
import type { Resultados } from "./premios";

export const PEDREA_COMPLETA = 1794;

export type DatosElEspanol = {
  resultados: Partial<Resultados> & { pedrea: string[] };
  completo: boolean;
  algo: boolean; // ya ha salido algún premio
};

function numeros(grupo: unknown): string[] {
  if (!grupo || Array.isArray(grupo)) return [];
  return Object.keys(grupo as object).filter((n) => /^\d{5}$/.test(n));
}

export function parsearElEspanol(d: any): DatosElEspanol {
  if (!d || typeof d !== "object" || !("1" in d)) throw new Error("El Español respondió con un formato inesperado");
  const pedreaBruta: unknown = d.minor?.number;
  const pedrea = Array.isArray(pedreaBruta)
    ? [...new Set(pedreaBruta.map(String).filter((n) => /^\d{5}$/.test(n)))]
    : [];
  const resultados = {
    primero: numeros(d["1"])[0],
    segundo: numeros(d["2"])[0],
    tercero: numeros(d["3"])[0],
    cuartos: numeros(d["4"]),
    quintos: numeros(d["5"]),
    pedrea,
  };
  const completo =
    !!resultados.primero && !!resultados.segundo && !!resultados.tercero &&
    resultados.cuartos.length === 2 && resultados.quintos.length === 8 &&
    pedrea.length === PEDREA_COMPLETA;
  const algo = !!(resultados.primero || resultados.segundo || resultados.tercero ||
    resultados.cuartos.length || resultados.quintos.length || pedrea.length);
  return { resultados, completo, algo };
}

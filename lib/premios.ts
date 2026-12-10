// Cálculo de premios del Sorteo Extraordinario de Navidad.
// Todos los importes son POR DÉCIMO (20 €). Para una participación de X €,
// el premio es X / 20 * premio por décimo.
//
// Reglas comprobadas con la lista de 2025 (importes por serie / 10):
//  - 1º 400.000 · 2º 125.000 · 3º 50.000 · 4º 20.000 · 5º 6.000 · pedrea 100
//  - Aproximaciones (anterior y posterior): 1º 2.000 · 2º 1.250 · 3º 960
//  - Centena (mismas 3 primeras cifras) de 1º, 2º, 3º y de cada 4º: 100
//  - Dos últimas cifras de 1º, 2º y 3º: 100
//  - Reintegro (última cifra del 1º): 20
//  - Los premios menores se suman entre sí (p. ej. centena + terminación +
//    reintegro, o pedrea + reintegro). Un número premiado con 1º–5º no
//    cobra su propia centena, terminación ni reintegro.

export type Resultados = {
  primero: string;
  segundo: string;
  tercero: string;
  cuartos: string[]; // 2
  quintos: string[]; // 8
  pedrea: string[]; // 1.794
};

export type Concepto = { concepto: string; importe: number };

export const PRECIO_DECIMO = 20;

export function normalizarNumero(n: string | number): string {
  const s = String(n).replace(/\D/g, "");
  if (s.length === 0 || s.length > 5) throw new Error(`Número no válido: ${n}`);
  return s.padStart(5, "0");
}

function vecinos(n: string): [string, string] {
  const v = parseInt(n, 10);
  const ant = v === 0 ? 99999 : v - 1;
  const pos = v === 99999 ? 0 : v + 1;
  return [String(ant).padStart(5, "0"), String(pos).padStart(5, "0")];
}

export function detallePremio(numero: string | number, r: Resultados): Concepto[] {
  const n = normalizarNumero(numero);
  const p1 = normalizarNumero(r.primero);
  const p2 = normalizarNumero(r.segundo);
  const p3 = normalizarNumero(r.tercero);
  const c4 = r.cuartos.map(normalizarNumero);
  const c5 = r.quintos.map(normalizarNumero);

  if (n === p1) return [{ concepto: "Primer premio (El Gordo)", importe: 400000 }];
  if (n === p2) return [{ concepto: "Segundo premio", importe: 125000 }];
  if (n === p3) return [{ concepto: "Tercer premio", importe: 50000 }];
  if (c4.includes(n)) return [{ concepto: "Cuarto premio", importe: 20000 }];
  if (c5.includes(n)) return [{ concepto: "Quinto premio", importe: 6000 }];

  const out: Concepto[] = [];
  const add = (concepto: string, importe: number) => out.push({ concepto, importe });

  if (r.pedrea.some((x) => normalizarNumero(x) === n)) add("Pedrea", 100);

  if (vecinos(p1).includes(n)) add("Aproximación al Gordo", 2000);
  if (vecinos(p2).includes(n)) add("Aproximación al 2º premio", 1250);
  if (vecinos(p3).includes(n)) add("Aproximación al 3º premio", 960);

  const cen = n.slice(0, 3);
  if (cen === p1.slice(0, 3)) add("Centena del Gordo", 100);
  if (cen === p2.slice(0, 3)) add("Centena del 2º premio", 100);
  if (cen === p3.slice(0, 3)) add("Centena del 3º premio", 100);
  c4.forEach((c, i) => {
    if (cen === c.slice(0, 3)) add(`Centena del 4º premio (${c})`, 100);
  });

  const dos = n.slice(3);
  if (dos === p1.slice(3)) add("Dos últimas cifras del Gordo", 100);
  if (dos === p2.slice(3)) add("Dos últimas cifras del 2º premio", 100);
  if (dos === p3.slice(3)) add("Dos últimas cifras del 3º premio", 100);

  if (n.slice(4) === p1.slice(4)) add("Reintegro", 20);

  return out;
}

export function premioPorDecimo(numero: string | number, r: Resultados): number {
  return detallePremio(numero, r).reduce((s, c) => s + c.importe, 0);
}

/** Premio que corresponde a una participación de `jugado` euros. */
export function premioParticipacion(jugado: number, premioDecimo: number): number {
  return Math.round(((jugado / PRECIO_DECIMO) * premioDecimo) * 100) / 100;
}

/**
 * Lee una cantidad como la escribe la gente en un Excel: "4,40", "20/7",
 * "20+20/13", "10". Solo admite números y + - * / ( ). Devuelve null si no vale.
 */
export function leerImporte(texto: string): number | null {
  const s = texto.replace(/€/g, "").replace(/\s+/g, "").replace(/,/g, ".");
  if (!s || !/^[0-9.+\-*/()]+$/.test(s)) return null;
  let i = 0;
  const peek = () => s[i];
  function num(): number {
    if (peek() === "(") {
      i++;
      const v = expr();
      if (peek() !== ")") throw new Error();
      i++;
      return v;
    }
    if (peek() === "-") { i++; return -num(); }
    const m = /^\d+(\.\d+)?|^\.\d+/.exec(s.slice(i));
    if (!m) throw new Error();
    i += m[0].length;
    return parseFloat(m[0]);
  }
  function term(): number {
    let v = num();
    while (peek() === "*" || peek() === "/") {
      const op = s[i++];
      const b = num();
      v = op === "*" ? v * b : v / b;
    }
    return v;
  }
  function expr(): number {
    let v = term();
    while (peek() === "+" || peek() === "-") {
      const op = s[i++];
      const b = term();
      v = op === "+" ? v + b : v - b;
    }
    return v;
  }
  try {
    const v = expr();
    if (i !== s.length || !isFinite(v) || v <= 0) return null;
    return Math.round(v * 10000) / 10000;
  } catch {
    return null;
  }
}

/**
 * Extrae los números de la pedrea de un texto pegado (de la web oficial o de un
 * periódico). Acepta "79445", "79.445" o "00082". Ignora importes con €.
 */
export function extraerNumeros(texto: string): string[] {
  const re = /(?<![\d.,])(\d{2}\.?\d{3})(?![\d.,]|\s*€)/g;
  const set = new Set<string>();
  for (const m of texto.matchAll(re)) set.add(m[1].replace(".", ""));
  return [...set].sort();
}

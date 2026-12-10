// Pruebas con datos reales del sorteo del 22/12/2025 (lista de El Debate,
// importes por serie divididos entre 10).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  premioPorDecimo, premioParticipacion, leerImporte, extraerNumeros, type Resultados,
} from "../lib/premios.ts";

const r2025: Resultados = {
  primero: "79432",
  segundo: "70048",
  tercero: "90693",
  cuartos: ["78477", "25508"],
  quintos: ["23112", "60649", "77715", "25412", "61366", "94273", "41716", "18669"],
  pedrea: ["79445", "79476", "88952", "25041", "17000", "69567"],
};

const casos: [string, number][] = [
  ["79432", 400000], ["70048", 125000], ["90693", 50000], ["78477", 20000], ["94273", 6000],
  ["79431", 2100], ["79433", 2100], // aproximación + centena
  ["70047", 1350], ["70049", 1350],
  ["90692", 1080], ["90694", 1060], // 3º: aprox + centena (+ reintegro)
  ["79402", 120], ["79445", 200], ["79448", 200], ["79493", 200], ["79476", 200],
  ["70032", 220], ["70093", 200], ["78478", 100], ["78472", 120],
  ["94272", 20], ["25032", 120], ["25048", 100], ["25093", 100], ["25041", 100],
  ["88952", 120], ["17000", 100],
  // Números del Excel de Amaya
  ["44932", 120], ["87022", 20], ["69562", 20], ["39249", 0], ["40207", 0], ["96060", 0],
  ["17005", 0], ["23824", 0], ["33296", 0],
];

for (const [n, esperado] of casos) {
  test(`premio de ${n}`, () => assert.equal(premioPorDecimo(n, r2025), esperado));
}

test("participaciones como en el Excel", () => {
  assert.equal(premioParticipacion(20 / 7, 120), 17.14);
  assert.equal(premioParticipacion(4.4, 20), 4.4);
});

test("leer importes", () => {
  assert.equal(leerImporte("20/7"), 2.8571);
  assert.equal(leerImporte("20+20/5+20/7"), 26.8571);
  assert.equal(leerImporte("4,40 €"), 4.4);
  assert.equal(leerImporte("abc"), null);
  assert.equal(leerImporte("0"), null);
});

test("extraer pedrea de un texto pegado", () => {
  const txt = "00082 00112 79.445 | P | 1.000€\n 4.000.000€ 12345 20€";
  assert.deepEqual(extraerNumeros(txt), ["00082", "00112", "12345", "79445"]);
});

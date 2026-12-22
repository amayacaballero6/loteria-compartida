// Lectura del JSON de El Español, con la misma forma que tenía el de 2025.
import { test } from "node:test";
import assert from "node:assert/strict";
import { parsearElEspanol } from "../lib/elespanol-parser.ts";
import { premioPorDecimo, type Resultados } from "../lib/premios.ts";

const o = (...ns: string[]) => Object.fromEntries(ns.map((n) => [n, { number: n, price: 1 }]));
// 1.794 números de pedrea distintos (incluye los reales que usamos en las pruebas).
const reales = ["79445", "79476", "88952", "25041", "17000", "69567"];
const pedrea = [...reales];
for (let i = 0; pedrea.length < 1794; i += 37) {
  const n = String(i).padStart(5, "0");
  if (!pedrea.includes(n) && !n.startsWith("794") && !n.startsWith("700") && !n.startsWith("906")) pedrea.push(n);
}

const json2025 = {
  "1": o("79432"), "2": o("70048"), "3": o("90693"),
  "4": o("78477", "25508"),
  "5": o("23112", "60649", "77715", "25412", "61366", "94273", "41716", "18669"),
  approximation: [], hundred: [], ending: [], reimbursement: [],
  minor: { number: pedrea, price: 1000 },
};

test("el JSON vacío del día del sorteo se lee como pendiente", () => {
  const d = parsearElEspanol({ "1": [], "2": [], "3": [], "4": [], "5": [], approximation: [], hundred: [], ending: [], reimbursement: [] });
  assert.equal(d.completo, false);
  assert.equal(d.algo, false);
});

test("a mitad de sorteo: hay premios pero no está completo", () => {
  const d = parsearElEspanol({ ...json2025, "2": [], minor: { number: pedrea.slice(0, 500), price: 1000 } });
  assert.equal(d.completo, false);
  assert.equal(d.algo, true);
});

test("el JSON completo da los premios correctos", () => {
  const d = parsearElEspanol(json2025);
  assert.equal(d.completo, true);
  const r = d.resultados as Resultados;
  assert.equal(r.primero, "79432");
  assert.deepEqual(r.cuartos.sort(), ["25508", "78477"]);
  assert.equal(r.quintos.length, 8);
  assert.equal(premioPorDecimo("79431", r), 2100);
  assert.equal(premioPorDecimo("79445", r), 200);
  assert.equal(premioPorDecimo("88952", r), 120);
  assert.equal(premioPorDecimo("44932", r), 120);
  assert.equal(premioPorDecimo("39249", r), 0);
});

test("un formato raro da error en vez de resultados vacíos", () => {
  assert.throws(() => parsearElEspanol({ error: 1 }));
});

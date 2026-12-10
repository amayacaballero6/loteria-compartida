"use client";
import { useRef, useState } from "react";

// Lee el número de una foto del décimo o de la papeleta, en el propio móvil.
// La foto no se sube a ningún sitio: se procesa aquí y se descarta.

async function reducir(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const max = 1800;
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const ctx = c.getContext("2d")!;
  ctx.filter = "grayscale(1) contrast(1.4)";
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return await new Promise((ok) => c.toBlob((b) => ok(b!), "image/jpeg", 0.9));
}

export function candidatos(texto: string) {
  const numeros = new Set<string>();
  const lineas = texto.split(/\n/);
  for (const l of [texto, ...lineas.map((x) => x.replace(/(?<=\d)[ .](?=\d)/g, ""))]) {
    for (const m of l.matchAll(/(?<![\d,.])\d{5}(?![\d,.])/g)) numeros.add(m[0]);
  }
  const importes = new Set<string>();
  for (const m of texto.matchAll(/(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:€|eur)/gi)) {
    const v = m[1].replace(".", ",");
    if (parseFloat(v.replace(",", ".")) > 0) importes.add(v);
  }
  return { numeros: [...numeros].slice(0, 6), importes: [...importes].slice(0, 5) };
}

export default function Foto({ onLeido }: { onLeido: (numero?: string, jugado?: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progreso, setProgreso] = useState<number | null>(null);
  const [res, setRes] = useState<{ numeros: string[]; importes: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function leer(file: File) {
    setError(null);
    setRes(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setProgreso(0);
    try {
      const { default: Tesseract } = await import("tesseract.js");
      const { data } = await Tesseract.recognize(await reducir(file), "spa", {
        logger: (m: any) => { if (m.status === "recognizing text") setProgreso(Math.round(m.progress * 100)); },
      });
      const c = candidatos(data.text);
      setRes(c);
      if (c.numeros.length === 1) onLeido(c.numeros[0], c.importes.length === 1 ? c.importes[0] : undefined);
      if (!c.numeros.length) setError("No he encontrado ningún número de 5 cifras. Prueba con más luz y la foto recta, o escríbelo a mano.");
    } catch {
      setError("No he podido leer la foto. Escribe el número a mano.");
    } finally {
      setProgreso(null);
    }
  }

  return (
    <div>
      <input ref={input} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) leer(f); e.target.value = ""; }} />
      <button type="button" className="boton sec ancho" onClick={() => input.current?.click()} disabled={progreso !== null}>
        📷 {progreso !== null ? `Leyendo la foto… ${progreso}%` : "Hacer una foto al décimo o papeleta"}
      </button>
      {preview && <img src={preview} alt="Foto del décimo" className="foto-preview" />}
      {res && res.numeros.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <p className="ayuda">{res.numeros.length === 1 ? "He leído este número. Compruébalo:" : "¿Cuál es el número? Toca el correcto:"}</p>
          <div className="chips">
            {res.numeros.map((n) => <button type="button" key={n} className="chip" onClick={() => onLeido(n)}>{n}</button>)}
          </div>
          {res.importes.length > 0 && (
            <>
              <p className="ayuda" style={{ marginTop: 8 }}>Cantidades que aparecen (toca la que juegas):</p>
              <div className="chips">
                {res.importes.map((n) => <button type="button" key={n} className="chip" onClick={() => onLeido(undefined, n)}>{n} €</button>)}
              </div>
            </>
          )}
        </div>
      )}
      {error && <p className="mensaje mal">{error}</p>}
      <p className="ayuda">La foto se lee en tu móvil y no se guarda en ningún sitio.</p>
    </div>
  );
}

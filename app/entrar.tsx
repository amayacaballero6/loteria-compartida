"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseNavegador } from "@/lib/supabase/client";

// Entrada sin contraseña: se manda un código de 6 cifras al email.
// (Un código funciona mejor que un enlace cuando la web está instalada en el móvil.)
export default function Entrar() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [codigo, setCodigo] = useState("");
  const [paso, setPaso] = useState<"email" | "codigo">("email");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pedirCodigo(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    const { error } = await supabaseNavegador().auth.signInWithOtp({
      email: email.trim(),
      options: { shouldCreateUser: true },
    });
    setCargando(false);
    if (error) setError(error.message.includes("rate") ? "Has pedido muchos códigos seguidos. Espera un minuto." : "No hemos podido mandar el código. Revisa el email.");
    else setPaso("codigo");
  }

  async function comprobarCodigo(e: React.FormEvent) {
    e.preventDefault();
    setCargando(true);
    setError(null);
    const { error } = await supabaseNavegador().auth.verifyOtp({ email: email.trim(), token: codigo.trim(), type: "email" });
    setCargando(false);
    if (error) setError("Ese código no vale o ha caducado. Prueba otra vez.");
    else router.refresh();
  }

  return (
    <div className="tarjeta">
      {paso === "email" ? (
        <form onSubmit={pedirCodigo}>
          <label htmlFor="email">Tu email</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nombre@ejemplo.com" />
          <p className="ayuda">Te mandamos un código para entrar. Sin contraseñas.</p>
          <button className="boton ancho" style={{ marginTop: 12 }} disabled={cargando}>
            {cargando ? "Enviando…" : "Recibir código"}
          </button>
        </form>
      ) : (
        <form onSubmit={comprobarCodigo}>
          <label htmlFor="codigo">Código que te hemos enviado a {email}</label>
          <input id="codigo" inputMode="numeric" autoComplete="one-time-code" className="campo-numero" maxLength={8} value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))} placeholder="······" />
          <p className="ayuda">Si no lo ves, mira en la carpeta de spam.</p>
          <button className="boton ancho" style={{ marginTop: 12 }} disabled={cargando || codigo.length < 6}>
            {cargando ? "Comprobando…" : "Entrar"}
          </button>
          <button type="button" className="boton sec ancho" style={{ marginTop: 8 }} onClick={() => { setPaso("email"); setCodigo(""); }}>
            Cambiar email
          </button>
        </form>
      )}
      {error && <p className="mensaje mal">{error}</p>}
    </div>
  );
}

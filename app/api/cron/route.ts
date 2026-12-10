import { NextResponse } from "next/server";
import { comprobar } from "@/lib/comprobar";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

// Vercel llama aquí el 22 y el 23 de diciembre por la tarde.
export async function GET(req: Request) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const mensaje = await comprobar({ forzar: true });
  return NextResponse.json({ mensaje });
}

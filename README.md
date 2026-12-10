# Lotería compartida

Web para apuntar décimos y participaciones de la Lotería de Navidad. Cada persona
entra con su email (código de 6 cifras, sin contraseña) y solo ve lo suyo. Tras el
sorteo, la web comprueba todos los números y manda a cada uno un email (y una
notificación en el móvil, si la activa) con lo que le ha tocado.

- **Next.js** en Vercel · **Supabase** (login y base de datos con RLS)
- **Fotos**: se leen en el propio móvil con Tesseract; no se suben ni se guardan.
- **Resultados**: API de El País (automático) o carga manual desde `/admin`.
- **Cálculo de premios**: `lib/premios.ts`, probado con el sorteo de 2025 (`npm test`).

Variables necesarias: `.env.example`. Esquema de base de datos: `supabase/schema.sql`.

Para otro año: cambia `NEXT_PUBLIC_SORTEO_ID`, `NEXT_PUBLIC_SORTEO_FECHA` y
`NEXT_PUBLIC_SORTEO_NOMBRE` en Vercel. Las participaciones de cada año quedan separadas.

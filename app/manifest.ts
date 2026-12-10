import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lotería compartida",
    short_name: "Lotería",
    description: "Apunta tus décimos y participaciones y entérate de lo que te ha tocado.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf6ec",
    theme_color: "#a3122a",
    lang: "es",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}

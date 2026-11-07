import type { MetadataRoute } from "next";

// Served at /manifest.webmanifest. The dApp Store's webshell CLI reads name, icons and colors from it.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Proofly",
    short_name: "Proofly",
    start_url: "/",
    display: "standalone",
    background_color: "#08080D",
    theme_color: "#08080D",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}

// Web app manifest: tells the phone this site can be installed as an app.
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kaam Chori",
    short_name: "Kaam Chori",
    description: "Whose turn is it to clean?",
    start_url: "/",
    display: "standalone",
    background_color: "#0d0d0f", // dark: the app opens in dark mode by default
    theme_color: "#0d0d0f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}

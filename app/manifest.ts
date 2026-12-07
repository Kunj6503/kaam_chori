// Web app manifest: tells the phone this site can be installed as an app.
import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "House Cleaning",
    short_name: "Cleaning",
    description: "Whose turn is it to clean?",
    start_url: "/",
    display: "standalone",
    background_color: "#eef1ef",
    theme_color: "#eef1ef",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}

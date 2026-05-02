import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Joe & Hilda Trip Planner",
    short_name: "Trip Planner",
    description: "2023 Cougar 26RBS Departure Assistant",
    start_url: "/",
    display: "standalone",
    background_color: "#faf9f7",
    theme_color: "#5b7a3a",
    orientation: "portrait",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}

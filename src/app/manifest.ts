import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM",
    short_name: "UniSmart SMS",
    description:
      "Multi-University Smart Student Management System with PostgreSQL tenant isolation, RBAC, and cryptographic verification.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#070a11",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/icon/192",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon/512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

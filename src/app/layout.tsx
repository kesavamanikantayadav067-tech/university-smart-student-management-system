import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#2563eb" },
    { media: "(prefers-color-scheme: dark)", color: "#070a11" },
  ],
};

export const metadata: Metadata = {
  title: "UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM",
  description:
    "Production-ready Multi-University ERP & Student Management System with strict tenant isolation, PostgreSQL persistence, RBAC, and cryptographic verification.",
  appleWebApp: {
    capable: true,
    title: "UniSmart SMS",
    statusBarStyle: "default",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className="h-full antialiased font-sans"
    >
      <body className="min-h-full flex flex-col">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

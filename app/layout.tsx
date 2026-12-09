import type { Metadata, Viewport } from "next";
import { Barlow } from "next/font/google";
import "./globals.css";

// Bahnschrift es la tipografía del manual; Barlow (de proporciones DIN) es el respaldo web.
const barlow = Barlow({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-barlow" });

export const metadata: Metadata = {
  title: "Jirka Asistencia",
  description: "Marcación de asistencia · Jirka Restaurant Nikkei · Huaraz",
  icons: { icon: "/icon.png", apple: "/icon.png" },
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { themeColor: "#0b0b0b", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PE" className={barlow.variable}>
      <body>{children}</body>
    </html>
  );
}

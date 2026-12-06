import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  IBM_Plex_Mono,
  Instrument_Sans,
  Instrument_Serif,
} from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ui/Toast";
import { PwaRegister } from "@/components/app/PwaRegister";

const body = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument",
  display: "swap",
});

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-bricolage",
  display: "swap",
});

const serif = Instrument_Serif({
  weight: "400",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const mono = IBM_Plex_Mono({
  weight: ["400", "500", "600"],
  subsets: ["latin"],
  variable: "--font-plex",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.SOMNIA_PUBLIC_ORIGIN || process.env.NEXT_PUBLIC_APP_URL || "https://somnia.app"
  ),
  title: {
    default: "Somnia — Your money works the night shift",
    template: "%s · Somnia",
  },
  description:
    "Somnia runs five hand-tuned trading bots on Deriv while you sleep. Beautifully simple, automatic risk protection, built for your phone.",
  applicationName: "Somnia",
  appleWebApp: {
    capable: true,
    title: "Somnia",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false, email: false, address: false },
  icons: {
    icon: [
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "Somnia — Your money works the night shift",
    description:
      "Five ready-made trading bots. One switch. Automatic risk protection while you sleep.",
    type: "website",
    images: ["/icons/icon-512.png"],
  },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  themeColor: "#06070b",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body
        className={`${body.variable} ${display.variable} ${serif.variable} ${mono.variable} font-sans antialiased`}
      >
        <div className="app-bg" />
        <div className="app-noise" />
        <ToastProvider>{children}</ToastProvider>
        <PwaRegister />
      </body>
    </html>
  );
}

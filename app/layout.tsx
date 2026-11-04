import type { Metadata, Viewport } from "next";
import { Commissioner, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./components/providers";
import { AppHeader } from "./components/app-header";

const ui = Commissioner({
  variable: "--font-ui",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const code = IBM_Plex_Mono({
  variable: "--font-code",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Proofly",
  description:
    "Reviews from verified participants. Participation credentials and review fingerprints on Solana devnet.",
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${ui.variable} ${code.variable} antialiased`}>
        <Providers>
          <div className="shell">
            <AppHeader />
            <main className="app-body">{children}</main>
          </div>
        </Providers>
      </body>
    </html>
  );
}

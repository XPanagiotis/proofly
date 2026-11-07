import type { Metadata, Viewport } from "next";
import { DM_Mono, Sora } from "next/font/google";
import "./globals.css";
import { Providers } from "./components/providers";
import { AppHeader } from "./components/app-header";
import { SiteFooter } from "./components/site-footer";
import { DARK } from "./lib/brand-tokens";

const ui = Sora({
  variable: "--font-ui",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const code = DM_Mono({
  variable: "--font-code",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Proofly",
  description:
    "Reviews from verified participants. Participation credentials and review fingerprints on Solana devnet.",
  openGraph: {
    title: "Proofly",
    description: "Reviews only from people who were there.",
    siteName: "Proofly",
    type: "website",
  },
  twitter: { card: "summary_large_image" },
  icons: {
    icon: "/icon.svg",
    shortcut: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: DARK.bg, // components/theme-toggle.tsx follows the theme after that
  colorScheme: "dark light",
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
    // The font variables go on <html>: --font-sans and --font-mono in globals.css are computed on
    // :root, so on <body> they would be undefined there and the whole app falls back to system fonts.
    <html
      lang="en"
      className={`${ui.variable} ${code.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased">
        <Providers>
          <div className="shell">
            <AppHeader />
            <main className="app-body">{children}</main>
            <SiteFooter />
          </div>
        </Providers>
      </body>
    </html>
  );
}

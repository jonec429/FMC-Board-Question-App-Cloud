import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import Providers from "./providers";

const poppins = Poppins({ 
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: '--font-poppins',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: "#1e3a8a",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "FMC Board Review App (BRQ)",
  description: "FMC Board Review App (BRQ) — Advanced Resident Performance & Quiz System",
  applicationName: "FMC BRQ",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/pwa-icon.svg", type: "image/svg+xml" },
    ],
    apple: { url: "/icons/apple-touch-icon.png" },
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FMC BRQ",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${poppins.variable} ${poppins.className}`} suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              try {
                var valid = ['light', 'minimal', 'paper', 'sage', 'dark', 'slate', 'midnight'];
                var darkSet = { dark: 1, slate: 1, midnight: 1 };
                var t = localStorage.getItem('fmc_theme');
                if (!t || valid.indexOf(t) === -1) {
                  t = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                }
                var root = document.documentElement;
                root.setAttribute('data-theme', t);
                if (darkSet[t]) {
                  root.classList.add('dark');
                  if (t !== 'dark') root.classList.add(t);
                } else {
                  root.classList.add('light');
                  if (t !== 'light') root.classList.add(t);
                }
                var meta = document.querySelector('meta[name="color-scheme"]');
                if (meta) meta.content = darkSet[t] ? 'dark' : 'light';

                var rawF = localStorage.getItem('fmc_theme_filters');
                if (rawF) {
                  var f = JSON.parse(rawF);
                  root.setAttribute('data-calm', f && f.calmMode ? 'true' : 'false');
                  root.setAttribute('data-intensity', f && (f.colorIntensity === 'muted' || f.colorIntensity === 'mono') ? f.colorIntensity : 'standard');
                  root.setAttribute('data-warmth', f && (f.warmth === 'warm' || f.warmth === 'amber') ? f.warmth : 'neutral');
                  root.setAttribute('data-contrast', f && f.readingContrast === 'high' ? 'high' : 'normal');
                }
              } catch (e) {}
            `,
          }}
        />
      </head>
      <body className={`${poppins.className} ${poppins.variable} font-sans bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 transition-colors duration-200`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { brand } from "@/config/brand";
import "./globals.css";

const display = Instrument_Sans({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

const data = JetBrains_Mono({
  variable: "--font-data",
  subsets: ["latin"],
  weight: ["400", "500"],
  display: "swap",
});

export const metadata: Metadata = {
  title: `${brand.name}. Space weather, translated`,
  description: brand.sub,
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#070B14" },
    { media: "(prefers-color-scheme: light)", color: "#F3EFE6" },
  ],
};

// Runs before paint: restores the theme and decides whether the intro will play.
// Without JS this never runs, so nothing is hidden.
const bootScript = `(function(){try{
var d=document.documentElement,t=localStorage.getItem('helio-theme');
if(t==='light'||t==='dark')d.setAttribute('data-theme',t);
var rm=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
if(!rm&&!sessionStorage.getItem('helio-intro')){d.classList.add('intro-pending');
setTimeout(function(){d.classList.remove('intro-pending')},7000);}
}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" data-theme="dark" className={`${display.variable} ${data.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}

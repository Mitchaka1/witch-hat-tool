import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import OnboardingProvider from "@/components/onboarding/OnboardingProvider";

const geistSans = localFont({
  src: "../../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  variable: "--font-geist-sans",
});

const geistMono = localFont({
  src: "../../node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2",
  variable: "--font-geist-mono",
  preload: false,
});

const cinzel = localFont({
  src: "../../node_modules/@fontsource-variable/cinzel/files/cinzel-latin-wght-normal.woff2",
  variable: "--font-cinzel",
});

const garamond = localFont({
  src: "../../node_modules/@fontsource-variable/eb-garamond/files/eb-garamond-latin-wght-normal.woff2",
  variable: "--font-garamond",
});

const preview = {
  url: "/demo/preview.jpg",
  width: 1176,
  height: 672,
  alt: "Spell Forge: the symbol library, a hand-drawn Fire sigil, a grimoire page and an ink duel.",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://witch-hat-tool.vercel.app"),
  title: "Spell Forge | Witch Hat Atelier fan game",
  description:
    "Trace a seal, bind it in your grimoire and duel a rival. Explore 60 signs and sigils in this unofficial Witch Hat Atelier fan game.",
  // Let each route supply its own title and description for both cards.
  openGraph: { type: "website", siteName: "Spell Forge", images: [preview] },
  twitter: { card: "summary_large_image", images: [preview] },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${cinzel.variable} ${garamond.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <OnboardingProvider>{children}</OnboardingProvider>
      </body>
    </html>
  );
}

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

export const metadata: Metadata = {
  title: "Spell Forge | Witch Hat Atelier fan game",
  description:
    "An unofficial Witch Hat Atelier fan game. Explore 60 symbols, trace seals in guided lessons and take your grimoire into a duel.",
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

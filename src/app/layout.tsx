import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Frame Atelier — Bespoke Framing & Archival Prints, Lahore",
  description:
    "Standalone Lahore custom framing atelier and Epson L18050 archival pigment print studio. Framed prints and empty ornate front-glass frames delivered nationwide across Pakistan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link
          href="https://api.fontshare.com/v2/css?f[]=boska@400,500,700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased bg-[#f6f5f1] text-[#141413]">
        {children}
      </body>
    </html>
  );
}

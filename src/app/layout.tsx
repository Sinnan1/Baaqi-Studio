import SetTransfer from "@/components/SetTransfer";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "BAAQI · باقی — Bespoke Framing & Archival Prints, Lahore",
  description:
    "Custom frames and archival prints for photographs, artwork and keepsakes. Handcrafted in Lahore and delivered across Pakistan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link
          href="https://api.fontshare.com/v2/css?f[]=boska@400,500,700&f[]=satoshi@400,500,700&display=swap"
          rel="stylesheet"
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="antialiased">
        {children}
        <SetTransfer />
      </body>
    </html>
  );
}

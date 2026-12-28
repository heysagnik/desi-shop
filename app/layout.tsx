import type { Metadata, Viewport } from "next";
import { Anek_Latin, Noto_Serif_Display } from "next/font/google";
import "./globals.css";

const display = Noto_Serif_Display({ subsets: ["latin"], style: ["normal", "italic"], axes: ["wdth"], variable: "--font-noto-display" });
const text = Anek_Latin({ subsets: ["latin", "latin-ext"], variable: "--font-anek" });

export const metadata: Metadata = {
  title: "Meera Vastra Bhandar",
  description: "Talk to Meera, a shopkeeper who listens to the occasion and the budget and lays out clothes that suit both.",
};

export const viewport: Viewport = {
  themeColor: "#6b1230",
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}

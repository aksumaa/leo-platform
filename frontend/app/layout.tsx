import type { Metadata } from "next";
import { Manrope, Outfit } from "next/font/google";
import Script from "next/script";
import { AppProvider } from "@/components/providers/app-provider";
import { ConfirmHost } from "@/components/ui/confirm";
import { ToastViewport } from "@/components/ui/toast";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin", "cyrillic"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

export const instant = false;

export const metadata: Metadata = {
  title: "LEO — Learn. Organize. Grow.",
  description: "LEO brings thoughts, memories, knowledge, books, and learning into one personal space.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${manrope.variable} ${outfit.variable} h-full antialiased`} data-theme="light" data-scroll-behavior="smooth">
      <body className="min-h-full">
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <AppProvider>
          {children}
          <ToastViewport />
          <ConfirmHost />
        </AppProvider>
      </body>
    </html>
  );
}

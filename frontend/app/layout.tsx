import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Manrope, Outfit } from "next/font/google";
import { MobileViewport } from "@/components/layout/mobile-viewport";
import Script from "next/script";
import { AppProvider } from "@/components/providers/app-provider";
import { ErrorReporter } from "@/components/providers/error-reporter";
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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${manrope.variable} ${outfit.variable} h-full antialiased`} data-theme="light" data-scroll-behavior="smooth">
      <body className="min-h-full">
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
        <ErrorReporter />
        <AppProvider>
          {children}
          <ToastViewport />
          <ConfirmHost />
          <Suspense fallback={null}>
            <MobileViewport />
          </Suspense>
        </AppProvider>
      </body>
    </html>
  );
}

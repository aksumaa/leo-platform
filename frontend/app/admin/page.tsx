import type { Metadata } from "next";
import ClientPage from "./client-page";

export const instant = false;

export const metadata: Metadata = {
  title: "LEO admin",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ClientPage />;
}

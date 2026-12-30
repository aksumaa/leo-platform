import type { Metadata } from "next";
import { LegalPage } from "@/components/legal/legal-page";

// Drafts stay out of search results until they are approved.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function Page() {
  return <LegalPage kind="privacy" />;
}

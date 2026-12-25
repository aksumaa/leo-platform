import { Suspense } from "react";
import ClientPage from "./client-page";
import { LoadingState } from "@/components/ui/empty-state";

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<LoadingState label="Loading search" />}>
      <ClientPage />
    </Suspense>
  );
}

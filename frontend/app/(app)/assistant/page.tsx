import { Suspense } from "react";
import ClientPage from "./client-page";

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ClientPage />
    </Suspense>
  );
}

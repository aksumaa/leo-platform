import { Suspense, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { LoadingState } from "@/components/ui/empty-state";

export const instant = false;

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingState label="Loading workspace" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}

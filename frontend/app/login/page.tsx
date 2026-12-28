import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { LoadingState } from "@/components/ui/empty-state";

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingState label="Loading" />}>
      <AuthCard mode="login" />
    </Suspense>
  );
}

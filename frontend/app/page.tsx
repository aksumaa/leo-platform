import { MiniAppEntry } from "@/components/auth/mini-app-sign-in";
import { LandingPage } from "@/components/landing/landing-page";

export default function HomePage() {
  return (
    <MiniAppEntry>
      <LandingPage />
    </MiniAppEntry>
  );
}

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/LoginForm";

export default async function LoginPage() {
  // Verifikasi penuh ke DB (termasuk tokenVersion & isActive) agar sesi lama/dicabut
  // tidak pernah memicu redirect loop ERR_TOO_MANY_REDIRECTS.
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }
  return <LoginForm />;
}

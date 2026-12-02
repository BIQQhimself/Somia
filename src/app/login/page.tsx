import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthPage } from "@/components/auth/AuthPage";

export const metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await currentUser();
  if (user) redirect("/app");
  return <AuthPage mode="login" />;
}

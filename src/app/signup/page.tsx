import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { AuthPage } from "@/components/auth/AuthPage";

export const metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const user = await currentUser();
  if (user) redirect("/app");
  return <AuthPage mode="signup" />;
}

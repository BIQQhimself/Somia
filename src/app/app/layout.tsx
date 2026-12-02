import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { buildDashboard } from "@/lib/dashboard";
import { AppDataProvider } from "@/components/app/AppDataProvider";
import { AppShell } from "@/components/app/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const data = buildDashboard(user);

  return (
    <AppDataProvider initialData={data}>
      <AppShell>{children}</AppShell>
    </AppDataProvider>
  );
}

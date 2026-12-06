import type { Metadata } from "next";
import Link from "next/link";
import { currentAdmin } from "@/lib/admin";
import { AdminPanel } from "@/components/admin/AdminPanel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin console",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const admin = await currentAdmin();
  if (!admin) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#050807] px-6 text-center">
        <div className="max-w-md">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-mint">Somnia admin</p>
          <h1 className="mt-3 text-2xl font-semibold text-white">Admin access required</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            On a fresh deployment the first password signup is the super admin. Otherwise ask an existing admin to grant your
            account the admin role, or add your signed-in email to <code className="text-white/80">SOMNIA_ADMIN_EMAILS</code> and
            restart the server. No account tokens are ever shown here.
          </p>
          <Link href="/app" className="mt-5 inline-flex rounded-full border border-white/10 px-4 py-2 text-sm text-white">
            Back to Somnia
          </Link>
        </div>
      </main>
    );
  }
  return <AdminPanel adminEmail={admin.email} adminName={admin.name} />;
}

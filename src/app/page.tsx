import { currentUser } from "@/lib/auth";
import { Landing } from "@/components/landing/Landing";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await currentUser();
  return <Landing authed={Boolean(user)} />;
}

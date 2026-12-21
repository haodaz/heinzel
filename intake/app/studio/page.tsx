import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { StudioView } from "@/components/StudioView";
import { findUser } from "@/lib/account.server";
import { readGateConfig } from "@/lib/env";
import { tryGetSupabase } from "@/lib/http.server";
import { isOwnerLogin } from "@/lib/owner.server";
import { SESSION_COOKIE, readSession } from "@/lib/session";

export const dynamic = "force-dynamic";

/** Whether the visitor's session is the owner's account (OWNER_LOGIN). Anything missing or failing: no. */
async function visitorIsOwner(): Promise<boolean> {
  try {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    const session = readSession(token, readGateConfig().sessionSecret);
    if (!session?.userId) return false;
    const supabase = tryGetSupabase();
    const user = supabase ? await findUser(supabase, session.userId) : null;
    return isOwnerLogin(user?.login);
  } catch {
    return false;
  }
}

/** The admin room: "即将上线 / Coming soon" for the owner, a plain 404 for everyone else (signed in or not). */
export default async function StudioPage() {
  if (!(await visitorIsOwner())) notFound();
  return (
    <>
      <AppHeader />
      <main className="app-main page-main">
        <StudioView />
      </main>
    </>
  );
}

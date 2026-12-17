import { cookies } from "next/headers";
import { BrandLockup } from "@/components/brand";
import Dashboard from "@/components/dashboard";
import { CONNECT_MESSAGES } from "@/lib/search-console";
import { isSignedIn, loginRequired, SESSION_COOKIE } from "@/lib/server/session";

export default async function Home({ searchParams }: PageProps<"/">) {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  // The public demo has no database and no keys, so there is nothing to sign in to.
  if (process.env.DEMO_MODE) return <Dashboard canSignOut={false} demo/>;
  if (isSignedIn(session)) return <Dashboard canSignOut={loginRequired()}/>;

  const { google } = await searchParams;
  return <main className="login-screen">
    <section className="panel login-card">
      <BrandLockup/>
      <h1>Sign in to dashboard</h1>
      <p>This dashboard is private. Only the owner&apos;s Google account can sign in.</p>
      {typeof google === "string" && <p className="login-error" role="alert">{CONNECT_MESSAGES[google] ?? "Sign-in failed. Please try again."}</p>}
      <a className="button button-primary" href="/api/auth/login">Sign in with Google</a>
    </section>
  </main>;
}

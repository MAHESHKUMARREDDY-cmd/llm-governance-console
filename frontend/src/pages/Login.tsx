import { useState } from "react";
import { Building2, KeyRound, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Workspace = "internal" | "partner";

/**
 * Real sign-in against POST /api/auth/login.
 *
 * Internal and partner workspaces are separate audiences server-side: the
 * chosen workspace is sent as the login `audience`, and the API only issues
 * a partner token to accounts with an active tenant membership (partner
 * accounts are likewise rejected from the internal workspace). On success
 * the signed token is stored and the app reloads into the matching shell.
 */
export function LoginPage({ defaultWorkspace = "internal", partnerOnly = false }: {
  defaultWorkspace?: Workspace;
  partnerOnly?: boolean;
}) {
  const [workspace, setWorkspace] = useState<Workspace>(partnerOnly ? "partner" : defaultWorkspace);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      // Never send a stale token with the credential check itself.
      window.localStorage.removeItem("auth_token");
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password, audience: workspace }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "Sign-in failed. Please try again.");
      }
      window.localStorage.setItem("auth_token", body.access_token);
      window.localStorage.setItem("auth_audience", body.audience);
      window.localStorage.setItem("auth_email", body.email);
      window.location.assign(workspace === "partner" ? "/partner" : "/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <div className="text-4xl">🦙</div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">LLM Governance Console</h1>
          <p className="mt-1 text-sm text-muted-foreground">Sign in to continue</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <KeyRound className="h-5 w-5 text-primary" /> Sign in
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!partnerOnly && (
              <div className="mb-5 grid grid-cols-2 gap-2 rounded-lg bg-muted p-1" role="tablist" aria-label="Workspace">
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspace === "internal"}
                  onClick={() => { setWorkspace("internal"); setError(""); }}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
                    workspace === "internal" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Shield className="h-4 w-4" /> Internal admin
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspace === "partner"}
                  onClick={() => { setWorkspace("partner"); setError(""); }}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
                    workspace === "partner" ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Building2 className="h-4 w-4" /> Partner
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-2">
                <label htmlFor="login-email" className="text-sm font-medium">Email</label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={workspace === "partner" ? "you@partner-company.com" : "you@company.com"}
                  required
                />
              </div>
              <div className="grid gap-2">
                <label htmlFor="login-password" className="text-sm font-medium">Password</label>
                <Input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              {error && (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Signing in..." : workspace === "partner" ? "Sign in to Partner Console" : "Sign in to Admin Console"}
              </Button>
            </form>

            <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
              {workspace === "partner"
                ? "Partner sign-in only succeeds for accounts with an active tenant membership. Your tenant scope is re-checked on every request; internal governance data is never reachable with a partner session."
                : "Internal sign-in resolves your server-side role tier and permissions. Partner accounts must use the Partner workspace."}
            </p>
          </CardContent>
        </Card>

        {(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true") && (
          <Card>
            <CardContent className="space-y-1 p-4 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">
                {import.meta.env.DEV ? "Local seeded accounts (dev server only)" : "Demo sign-in details (public demo build)"}
              </p>
              <p>Internal admin: <code>admin@llm.local</code> / <code>Admin@123</code></p>
              <p>IT support: <code>helpdesk@llm.local</code> / <code>Support@123</code></p>
              <p>Partner owner: <code>partner@northstar.local</code> / <code>Partner@123</code></p>
              <p>Partner admin: <code>partner@atlas.local</code> / <code>Partner@123</code></p>
              {import.meta.env.VITE_DEMO_MODE === "true" && (
                <p>Demo build: the Partner workspace uses the partner accounts above; any email/password is accepted by the demo sign-in.</p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

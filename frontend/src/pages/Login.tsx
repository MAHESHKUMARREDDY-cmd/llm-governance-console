import { useState } from "react";
import { Building2, KeyRound, Shield, Mail, CheckCircle, UserPlus, LogIn, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Workspace = "internal" | "partner";

type OtpStage = "none" | "sending" | "verifying" | "verified";

/**
 * Real sign-in against POST /api/auth/login.
 *
 * Internal and partner workspaces are separate audiences server-side: the
 * chosen workspace is sent as the login `audience`, and the API only issues
 * a partner token to accounts with an active tenant membership (partner
 * accounts are likewise rejected from the internal workspace). On success
 * the signed token is stored and the app reloads into the matching shell.
 *
 * First-time login on managed domains (gmail.com, outlook.com, etc.):
 *   1. Login returns otp_required=true with a pre-auth token (password not yet validated).
 *   2. Frontend requests an OTP via POST /api/auth/otp-request.
 *   3. User enters the OTP via POST /api/auth/otp-verify.
 *   4. Frontend retries login with the password; is_first_login is now false,
 *      so password validation proceeds and a full JWT is issued.
 */
export function LoginPage({ defaultWorkspace = "internal", partnerOnly = false }: {
  defaultWorkspace?: Workspace;
  partnerOnly?: boolean;
}) {
  const [workspace, setWorkspace] = useState<Workspace>(partnerOnly ? "partner" : defaultWorkspace);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [otpStage, setOtpStage] = useState<OtpStage>("none");
  const [preAuthToken, setPreAuthToken] = useState<string | null>(null);
  const [showRegister, setShowRegister] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [forgotStage, setForgotStage] = useState<"email" | "code">("email");
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotCode, setForgotCode] = useState("");
  const [forgotPassword, setForgotPassword] = useState("");
  const [forgotConfirm, setForgotConfirm] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotSuccess, setForgotSuccess] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const [regEmail, setRegEmail] = useState("");
  const [regName, setRegName] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [regError, setRegError] = useState("");
  const [regSuccess, setRegSuccess] = useState("");
  const [regSubmitting, setRegSubmitting] = useState(false);
  const [regStage, setRegStage] = useState<"form" | "otp" | "done">("form");
  const [regOtpCode, setRegOtpCode] = useState("");

  const isOtpFlow = otpStage !== "none" && otpStage !== "verified";

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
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
      if (body.otp_required) {
        setPreAuthToken(body.access_token || null);
        setOtpStage("sending");
        const otpResp = await fetch("/api/auth/otp-request", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), purpose: "first_login" }),
        });
        const otpBody = await otpResp.json().catch(() => null);
        if (!otpResp.ok) {
          throw new Error(typeof otpBody?.detail === "string" ? otpBody.detail : "Failed to send OTP.");
        }
        setOtpStage("verifying");
        setSuccess("A verification code has been sent to your email. Enter it below.");
        return;
      }
      if (body.must_change_password) {
        window.localStorage.setItem("auth_must_change_password", "true");
        window.location.assign("/reset-password");
        return;
      }
      window.location.assign(workspace === "partner" ? "/partner" : "/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setRegError("");
    setRegSuccess("");
    setRegSubmitting(true);
    try {
      if (regPassword !== regConfirmPassword) {
        throw new Error("Passwords do not match.");
      }
      if (regPassword.length < 12) {
        throw new Error("Password must be at least 12 characters.");
      }
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: regEmail.trim(), password: regPassword, name: regName.trim() }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "Registration failed.");
      }
      setRegStage("otp");
      setRegOtpCode("");
      setRegPassword("");
      setRegConfirmPassword("");
      setRegSuccess(`Verification code sent to ${regEmail.trim()}. Enter it below to complete registration.`);
    } catch (err) {
      setRegError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleRegOtpSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setRegError("");
    setRegSuccess("");
    setRegSubmitting(true);
    try {
      const response = await fetch("/api/auth/otp-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: regEmail.trim(), code: regOtpCode.trim(), purpose: "registration" }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "Invalid verification code.");
      }
      setRegStage("done");
      setRegOtpCode("");
      setEmail(regEmail.trim());
      setRegSuccess("Registration complete. You can now sign in.");
    } catch (err) {
      setRegError(err instanceof Error ? err.message : "Verification failed. Please try again.");
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleRegResend = async () => {
    setRegError("");
    setRegSuccess("");
    setRegSubmitting(true);
    try {
      const response = await fetch("/api/auth/otp-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: regEmail.trim(), purpose: "registration" }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "Failed to resend the code.");
      }
      setRegSuccess("A new verification code has been sent to your email.");
    } catch (err) {
      setRegError(err instanceof Error ? err.message : "Failed to resend the code.");
    } finally {
      setRegSubmitting(false);
    }
  };

  const handleForgotRequest = async (event: React.FormEvent) => {
    event.preventDefault();
    setForgotError("");
    setForgotSuccess("");
    setForgotBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "Could not send the code.");
      }
      setForgotStage("code");
      setForgotSuccess(`If an account exists for ${forgotEmail.trim()}, a 6-digit code was sent to it.`);
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : "Could not send the code.");
    } finally {
      setForgotBusy(false);
    }
  };

  const handleForgotConfirm = async (event: React.FormEvent) => {
    event.preventDefault();
    setForgotError("");
    setForgotSuccess("");
    if (forgotPassword !== forgotConfirm) {
      setForgotError("Passwords do not match.");
      return;
    }
    setForgotBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: forgotEmail.trim(),
          otp_code: forgotCode.trim(),
          new_password: forgotPassword,
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "Password reset failed.");
      }
      setForgotSuccess("Password reset. You can now sign in with the new password.");
      setForgotCode("");
      setForgotPassword("");
      setForgotConfirm("");
      setEmail(forgotEmail.trim());
      setTimeout(() => {
        setShowForgot(false);
        setForgotStage("email");
        setForgotSuccess("");
      }, 2000);
    } catch (err) {
      setForgotError(err instanceof Error ? err.message : "Password reset failed.");
    } finally {
      setForgotBusy(false);
    }
  };

  const handleOtpSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/otp-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), code: otpCode, purpose: "first_login" }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "Invalid verification code.");
      }
      setOtpStage("verified");
      setSuccess("Email verified. Please sign in with your password.");
      setOtpCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const resendOtp = async () => {
    setError("");
    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/otp-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), purpose: "first_login" }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(typeof body?.detail === "string" ? body.detail : "Failed to resend OTP.");
      }
      setOtpStage("verifying");
      setSuccess("A new verification code has been sent to your email.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resend OTP.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4 sm:p-6">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center">
          <div className="inline-flex items-center justify-center h-12 w-12 rounded-xl bg-primary text-primary-foreground mb-4 shadow-sm">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            LLM Governance Console
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Sign in to your workspace
          </p>
        </div>

        <Card className="rounded-2xl border border-border shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="flex items-center gap-2 text-lg font-semibold text-foreground">
              <KeyRound className="h-5 w-5 text-primary" /> Sign in
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {!partnerOnly && (
              <div role="tablist" aria-label="Workspace" className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
                <button
                  type="button"
                  role="tab"
                  aria-selected={workspace === "internal"}
                  onClick={() => { setWorkspace("internal"); setError(""); }}
                  className={cn(
                    "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    workspace === "internal"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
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
                    "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    workspace === "partner"
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50",
                  )}
                >
                  <Building2 className="h-4 w-4" /> Partner
                </button>
              </div>
            )}

            {!showRegister && !showForgot && otpStage === "none" && (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-2">
                  <label htmlFor="login-email" className="text-sm font-medium text-foreground">Email</label>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={workspace === "partner" ? "you@partner-company.com" : "you@company.com"}
                    required
                    className="input"
                  />
                </div>
                <div className="grid gap-2">
                  <label htmlFor="login-password" className="text-sm font-medium text-foreground">Password</label>
                  <Input
                    id="login-password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="input"
                  />
                </div>
                {error && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                    {error}
                  </p>
                )}
                <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90" disabled={submitting}>
                  <LogIn className="h-4 w-4 mr-2" aria-hidden="true" />
                  {submitting ? "Signing in..." : workspace === "partner" ? "Sign in to Partner Console" : "Sign in to Admin Console"}
                </Button>
              </form>
            )}

            {!showRegister && otpStage === "verifying" && (
              <form onSubmit={handleOtpSubmit} className="space-y-4">
                <div className="grid gap-2">
                  <label htmlFor="otp-code" className="text-sm font-medium text-foreground">Verification code</label>
                  <Input
                    id="otp-code"
                    type="text"
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    maxLength={6}
                    required
                    className="input"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  A code was sent to <strong className="text-foreground">{email}</strong>. Enter it to verify your email.
                </p>
                {error && (
                  <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                    {error}
                  </p>
                )}
                {success && (
                  <p className="rounded-md border border-emerald-500/40 bg-emerald-50/10 px-3 py-2 text-sm text-emerald-700" role="status">
                    {success}
                  </p>
                )}
                <div className="flex items-center justify-between gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={resendOtp} disabled={submitting} className="text-foreground">
                    {submitting ? "Sending..." : "Resend code"}
                  </Button>
                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90" disabled={submitting || otpCode.length !== 6}>
                    {submitting ? "Verifying..." : "Verify code"}
                  </Button>
                </div>
              </form>
            )}

            {!showRegister && otpStage === "verified" && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-emerald-600">
                  <CheckCircle className="h-5 w-5 text-emerald-600" />
                  <span className="text-sm font-medium text-emerald-600">Email verified successfully.</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  Please sign in with your password to continue.
                </p>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid gap-2">
                    <label htmlFor="login-password-verified" className="text-sm font-medium text-foreground">Password</label>
                    <Input
                      id="login-password-verified"
                      type="password"
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="input"
                    />
                  </div>
                  {error && (
                    <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                      {error}
                    </p>
                  )}
                  <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90" disabled={submitting || !password}>
                    {submitting ? "Signing in..." : "Sign in"}
                  </Button>
                </form>
              </div>
            )}

            {showRegister && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-primary">
                  <UserPlus className="h-5 w-5 text-primary" />
                  <span className="text-sm font-medium text-primary">Create Account</span>
                </div>
                <p className="text-sm text-muted-foreground">
                  Create a new account, verify your email with the code we send you, then sign in.
                </p>
                {regStage === "form" && (<form onSubmit={handleRegisterSubmit} className="space-y-4">
                  <div className="grid gap-2">
                    <label htmlFor="reg-name" className="text-sm font-medium text-foreground">Full name</label>
                    <Input
                      id="reg-name"
                      type="text"
                      autoComplete="name"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="John Doe"
                      required
                      className="input"
                    />
                  </div>
                  <div className="grid gap-2">
                    <label htmlFor="reg-email" className="text-sm font-medium text-foreground">Email</label>
                    <Input
                      id="reg-email"
                      type="email"
                      autoComplete="email"
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@company.com"
                      required
                      className="input"
                    />
                  </div>
                  <div className="grid gap-2">
                    <label htmlFor="reg-password" className="text-sm font-medium text-foreground">Password</label>
                    <Input
                      id="reg-password"
                      type="password"
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="At least 12 characters"
                      required
                      minLength={12}
                      className="input"
                    />
                    <p className="text-xs text-muted-foreground">
                      At least 12 characters, uppercase, lowercase, digit, and special character.
                    </p>
                  </div>
                  <div className="grid gap-2">
                    <label htmlFor="reg-confirm-password" className="text-sm font-medium text-foreground">Confirm password</label>
                    <Input
                      id="reg-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      value={regConfirmPassword}
                      onChange={(e) => setRegConfirmPassword(e.target.value)}
                      placeholder="Confirm your password"
                      required
                      minLength={12}
                      className="input"
                    />
                  </div>
                  {regError && (
                    <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                      {regError}
                    </p>
                  )}
                  {regSuccess && (
                    <p className="rounded-md border border-emerald-500/40 bg-emerald-50/10 px-3 py-2 text-sm text-emerald-700" role="status">
                      {regSuccess}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <Button type="button" variant="outline" size="sm" onClick={() => { setShowRegister(false); setRegStage("form"); }} disabled={regSubmitting} className="text-foreground">
                      Back to sign in
                    </Button>
                    <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90" disabled={regSubmitting}>
                      {regSubmitting ? "Creating account..." : "Create account"}
                    </Button>
                  </div>
                </form>)}

                {regStage === "otp" && (
                  <form onSubmit={handleRegOtpSubmit} className="space-y-4">
                    <div className="grid gap-2">
                      <label htmlFor="reg-otp-code" className="text-sm font-medium text-foreground">Verification code</label>
                      <Input
                        id="reg-otp-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={regOtpCode}
                        onChange={(e) => setRegOtpCode(e.target.value.trim())}
                        placeholder="123456"
                        maxLength={6}
                        required
                        className="input"
                      />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      A code was sent to <strong className="text-foreground">{regEmail}</strong>. Enter it to complete registration. It expires in 10 minutes.
                    </p>
                    {regError && (
                      <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                        {regError}
                      </p>
                    )}
                    {regSuccess && (
                      <p className="rounded-md border border-emerald-500/40 bg-emerald-50/10 px-3 py-2 text-sm text-emerald-700" role="status">
                        {regSuccess}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <Button type="button" variant="outline" size="sm" onClick={handleRegResend} disabled={regSubmitting} className="text-foreground">
                        Resend code
                      </Button>
                      <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90" disabled={regSubmitting || regOtpCode.length !== 6}>
                        {regSubmitting ? "Verifying..." : "Verify & create account"}
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      onClick={() => { setRegStage("form"); setRegError(""); setRegSuccess(""); }}
                      disabled={regSubmitting}
                      className="text-primary underline hover:text-primary/80 focus:outline-none"
                    >
                      Back to registration details
                    </Button>
                  </form>
                )}

                {regStage === "done" && (
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 text-emerald-600">
                      <CheckCircle className="h-5 w-5 text-emerald-600" />
                      <span className="text-sm font-medium text-emerald-600">Registration complete.</span>
                    </div>
                    {regSuccess && (
                      <p className="rounded-md border border-emerald-500/40 bg-emerald-50/10 px-3 py-2 text-sm text-emerald-700" role="status">
                        {regSuccess}
                      </p>
                    )}
                    <Button
                      type="button"
                      className="w-full bg-primary text-primary-foreground hover:bg-primary/90"
                      onClick={() => {
                        setShowRegister(false);
                        setRegStage("form");
                        setRegEmail("");
                        setRegName("");
                        setRegOtpCode("");
                        setRegSuccess("");
                      }}
                    >
                      Back to sign in
                    </Button>
                  </div>
                )}
              </div>
            )}

            {showForgot && (
              <div className="space-y-4">
                {forgotStage === "email" ? (
                  <form onSubmit={handleForgotRequest} className="space-y-4">
                    <p className="text-sm text-muted-foreground">
                      Enter your account email. We send a 6-digit code to it. You then set a new password with the code.
                    </p>
                    <div className="grid gap-2">
                      <label htmlFor="forgot-email" className="text-sm font-medium text-foreground">Email</label>
                      <Input
                        id="forgot-email"
                        type="email"
                        autoComplete="email"
                        value={forgotEmail}
                        onChange={(e) => setForgotEmail(e.target.value)}
                        placeholder="you@company.com"
                        required
                        className="input"
                      />
                    </div>
                    {forgotError && (
                      <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                        {forgotError}
                      </p>
                    )}
                    {forgotSuccess && (
                      <p className="rounded-md border border-emerald-500/40 bg-emerald-50/10 px-3 py-2 text-sm text-emerald-700" role="status">
                        {forgotSuccess}
                      </p>
                    )}
                    <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90" disabled={forgotBusy}>
                      {forgotBusy ? "Sending..." : "Send code"}
                    </Button>
                  </form>
                ) : (
                  <form onSubmit={handleForgotConfirm} className="space-y-4">
                    <div className="grid gap-2">
                      <label htmlFor="forgot-code" className="text-sm font-medium text-foreground">Email code</label>
                      <Input
                        id="forgot-code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={forgotCode}
                        onChange={(e) => setForgotCode(e.target.value.trim())}
                        placeholder="123456"
                        maxLength={6}
                        required
                        className="input"
                      />
                    </div>
                    <div className="grid gap-2">
                      <label htmlFor="forgot-password" className="text-sm font-medium text-foreground">New password</label>
                      <Input
                        id="forgot-password"
                        type="password"
                        autoComplete="new-password"
                        value={forgotPassword}
                        onChange={(e) => setForgotPassword(e.target.value)}
                        placeholder="At least 12 characters"
                        required
                        minLength={12}
                        className="input"
                      />
                    </div>
                    <div className="grid gap-2">
                      <label htmlFor="forgot-confirm" className="text-sm font-medium text-foreground">Confirm new password</label>
                      <Input
                        id="forgot-confirm"
                        type="password"
                        autoComplete="new-password"
                        value={forgotConfirm}
                        onChange={(e) => setForgotConfirm(e.target.value)}
                        placeholder="Confirm your new password"
                        required
                        minLength={12}
                        className="input"
                      />
                    </div>
                    {forgotError && (
                      <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                        {forgotError}
                      </p>
                    )}
                    {forgotSuccess && (
                      <p className="rounded-md border border-emerald-500/40 bg-emerald-50/10 px-3 py-2 text-sm text-emerald-700" role="status">
                        {forgotSuccess}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => { setForgotStage("email"); setForgotError(""); setForgotSuccess(""); }}
                        disabled={forgotBusy}
                        className="text-foreground"
                      >
                        Back
                      </Button>
                      <Button type="submit" className="w-full bg-primary text-primary-foreground hover:bg-primary/90" disabled={forgotBusy || forgotCode.length !== 6}>
                        {forgotBusy ? "Saving..." : "Set new password"}
                      </Button>
                    </div>
                  </form>
                )}
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => { setShowForgot(false); setForgotStage("email"); setForgotError(""); setForgotSuccess(""); }}
                  className="text-primary underline hover:text-primary/80 focus:outline-none"
                >
                  Back to sign in
                </Button>
              </div>
            )}

            {!showRegister && !showForgot && otpStage === "none" && (
              <p className="mt-4 text-sm text-center">
                Don't have an account?{" "}
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => { setShowRegister(true); setRegStage("form"); setRegError(""); setRegSuccess(""); setRegOtpCode(""); setError(""); }}
                  className="text-primary underline hover:text-primary/80 focus:outline-none"
                >
                  Create account
                </Button>
                <span className="mx-1 text-muted-foreground">·</span>
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  onClick={() => {
                    setShowForgot(true);
                    setForgotEmail(email.trim());
                    setForgotStage("email");
                    setForgotError("");
                    setForgotSuccess("");
                  }}
                  className="text-primary underline hover:text-primary/80 focus:outline-none"
                >
                  Forgot password?
                </Button>
              </p>
            )}
          </CardContent>
        </Card>

        {(import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true") && (
          <Card className="rounded-2xl border border-border shadow-sm">
            <CardContent className="space-y-2 p-4 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">
                {import.meta.env.DEV ? "Local seeded accounts (dev server only)" : "Demo sign-in details (public demo build)"}
              </p>
              <p className="text-foreground">
                Internal admin: <code className="text-primary">{`admin@llm.local`}</code> / <code className="text-primary">{`Admin@123`}</code>
              </p>
              <p className="text-foreground">
                IT support: <code className="text-primary">{`helpdesk@llm.local`}</code> / <code className="text-primary">{`Support@123`}</code>
              </p>
              <p className="text-foreground">
                Partner owner: <code className="text-primary">{`partner@northstar.local`}</code> / <code className="text-primary">{`Partner@123`}</code>
              </p>
              <p className="text-foreground">
                Partner admin: <code className="text-primary">{`partner@atlas.local`}</code> / <code className="text-primary">{`Partner@123`}</code>
              </p>
              {import.meta.env.VITE_DEMO_MODE === "true" && (
                <p className="text-foreground">
                  Demo build: the Partner workspace uses the partner accounts above; any email/password is accepted by the demo sign-in.
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}

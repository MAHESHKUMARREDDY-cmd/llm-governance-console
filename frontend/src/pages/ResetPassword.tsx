import { useEffect, useState } from "react";
import { ArrowLeft, KeyRound, Clock, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Link } from "react-router-dom";

/**
 * Password reset / request page.
 *
 * Flows:
 * 1. First login (must_change_password=true): user can reset directly, no approval needed.
 * 2. Normal password change: user submits a request → Global Admin approves → user sets new password.
 * 3. Admin mode: Global Admin resets any user's password via PATCH /api/users/{id}/reset-password.
 */
export function ResetPassword() {
  const [mode, setMode] = useState<"request" | "reset" | "admin">("reset");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [sendingCode, setSendingCode] = useState(false);
  const [codeMessage, setCodeMessage] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  const [hasApprovedRequest, setHasApprovedRequest] = useState<boolean | null>(null);

  const token = window.localStorage.getItem("auth_token");
  const accountEmail = window.localStorage.getItem("auth_email") || "";
  const mustChange = window.localStorage.getItem("auth_must_change_password") === "true";

  useEffect(() => {
    // Check if user has an approved password change request.
    fetch("/api/users/password-change-requests?status=approved", {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data: any) => {
        setHasApprovedRequest(Array.isArray(data) && data.length > 0);
        if (mode === "reset" && !mustChange && !(Array.isArray(data) && data.length > 0)) {
          setMode("request");
        }
      })
      .catch(() => {
        // If we can't check, default to allowing reset for must_change users.
        if (mode === "reset" && !mustChange) setMode("request");
      });
  }, [token, mustChange, mode]);

  const passwordStrength = (pw: string): { score: number; feedback: string[] } => {
    const feedback: string[] = [];
    let score = 0;
    if (pw.length >= 12) score += 1; else feedback.push("Use at least 12 characters.");
    if (/[A-Z]/.test(pw)) score += 1; else feedback.push("Add an uppercase letter.");
    if (/[a-z]/.test(pw)) score += 1; else feedback.push("Add a lowercase letter.");
    if (/[0-9]/.test(pw)) score += 1; else feedback.push("Add a digit.");
    if (/[^A-Za-z0-9]/.test(pw)) score += 1; else feedback.push("Add a special character.");
    if (score < 5) feedback.push("Avoid common or guessable passwords.");
    return { score, feedback };
  };

  // Passwordless accounts (OIDC only) have no current password. They prove
  // control of the email with a one-time code instead, so a stolen session
  // token alone cannot add password login to the account.
  const handleSendCode = async () => {
    setError("");
    setCodeMessage("");
    if (!accountEmail) {
      setError("No account email in this session. Sign in again and retry.");
      return;
    }
    setSendingCode(true);
    try {
      const response = await fetch("/api/auth/password-reset-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: accountEmail }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(typeof body?.detail === "string" ? body.detail : "Could not send the code.");
      }
      setCodeMessage(`A 6-digit code was sent to ${accountEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the code.");
    } finally {
      setSendingCode(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      if (mode === "reset" && !currentPassword && !otpCode.trim()) {
        throw new Error("Enter your current password, or request an email code if your account has no password.");
      }

      // Request mode sends no password, so check the new password only when
      // one is actually submitted. Checking it in request mode blocked the
      // "Submit Request" button with a password-strength error.
      if (mode !== "request") {
        if (password !== confirmPassword) {
          throw new Error("Passwords do not match.");
        }
        const strength = passwordStrength(password);
        if (strength.score < 5) {
          throw new Error(strength.feedback.join(" "));
        }
      }

      if (mode === "admin") {
        const response = await fetch(`/api/users/reset-password-by-email`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ email, password }),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(typeof body?.detail === "string" ? body.detail : "Password reset failed.");
        }
        setSuccess(`Password reset for ${email}. The user must change it on next login.`);
        setEmail("");
        setPassword("");
        setConfirmPassword("");
      } else if (mode === "reset") {
        const response = await fetch("/api/users/me/password", {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({
            password,
            current_password: currentPassword || undefined,
            otp_code: otpCode || undefined,
          }),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          if (response.status === 403) {
            setMode("request");
            setError("An admin must approve your password change request before you can set a new password.");
            return;
          }
          throw new Error(typeof body?.detail === "string" ? body.detail : "Password reset failed.");
        }
        window.localStorage.removeItem("auth_must_change_password");
        setSuccess("Password reset successfully. You can now sign in with your new password.");
        setCurrentPassword("");
        setOtpCode("");
        setCodeMessage("");
        setPassword("");
        setConfirmPassword("");
        setTimeout(() => {
          window.location.assign("/login");
        }, 1500);
      } else {
        // Request mode: submit a password change request.
        const response = await fetch("/api/users/me/password-change-request", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ reason }),
        });
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          throw new Error(typeof body?.detail === "string" ? body.detail : "Request failed.");
        }
        setSuccess("Password change request submitted. An admin will review and approve it.");
        setReason("");
        setMode("reset");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/40 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <div className="text-4xl">🔑</div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight">
            {mode === "admin" ? "Reset User Password" : mode === "request" ? "Request Password Change" : "Reset Password"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === "admin"
              ? "Enter the user's email and a new temporary password."
              : mode === "request"
                ? "Request a password change. An admin must approve it before you can set a new password."
                : "Set a new strong password for your account."}
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              {mode === "admin" ? (
                <>
                  <KeyRound className="h-5 w-5 text-primary" />
                  <span>Admin Password Reset</span>
                </>
              ) : mode === "request" ? (
                <>
                  <Clock className="h-5 w-5 text-primary" />
                  <span>Request Password Change</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-5 w-5 text-primary" />
                  <span>New Password</span>
                </>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {mode === "admin" && (
              <div className="mb-4 p-3 rounded-lg bg-muted text-sm">
                <p className="font-medium mb-1">Global Admin mode</p>
                <p className="text-muted-foreground">
                  Reset any user's password. The user will be forced to change it on next login.
                </p>
              </div>
            )}
            {mode === "request" && (
              <div className="mb-4 p-3 rounded-lg bg-blue-50 text-sm border border-blue-100">
                <p className="font-medium text-blue-900 mb-1">Admin approval required</p>
                <p className="text-blue-800">
                  Submit your request below. A Global Admin will review it. Once approved, return here to set your new password.
                </p>
              </div>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "admin" && (
                <div className="grid gap-2">
                  <label htmlFor="reset-email" className="text-sm font-medium">User email</label>
                  <Input
                    id="reset-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@company.com"
                    required
                  />
                </div>
              )}
              {mode === "request" && (
                <div className="grid gap-2">
                  <label htmlFor="request-reason" className="text-sm font-medium">Reason for change</label>
                  <Input
                    id="request-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. I want a stronger password"
                    required
                  />
                </div>
              )}
              {mode === "reset" && (
                <>
                  <div className="grid gap-2">
                    <label htmlFor="reset-current-password" className="text-sm font-medium">Current password</label>
                    <Input
                      id="reset-current-password"
                      type="password"
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Your current password (if you have one)"
                    />
                  </div>
                  <div className="grid gap-2">
                    <label htmlFor="reset-otp" className="text-sm font-medium">Email code (no password yet)</label>
                    <div className="flex gap-2">
                      <Input
                        id="reset-otp"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.trim())}
                        placeholder="6-digit code"
                        maxLength={6}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleSendCode}
                        disabled={sendingCode}
                      >
                        {sendingCode ? "Sending..." : "Send code"}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Accounts that sign in with a provider and have no password must enter a code.
                    </p>
                    {codeMessage && (
                      <p className="text-xs text-muted-foreground" role="status">{codeMessage}</p>
                    )}
                  </div>
                </>
              )}
              <div className="grid gap-2">
                <label htmlFor="reset-password" className="text-sm font-medium">New password</label>
                <Input
                  id="reset-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "request" ? "(entered after approval)" : "At least 12 characters"}
                  required={mode !== "request"}
                  minLength={12}
                  disabled={mode === "request"}
                />
                {password && mode !== "request" && (
                  <div className="flex items-center gap-1 mt-1">
                    {passwordStrength(password).score >= 5 ? (
                      <span className="text-xs text-success font-medium">✓ Strong password</span>
                    ) : (
                      <span className="text-xs text-destructive font-medium">✗ Weak password</span>
                    )}
                  </div>
                )}
              </div>
              {mode !== "request" && (
                <div className="grid gap-2">
                  <label htmlFor="reset-confirm-password" className="text-sm font-medium">Confirm password</label>
                  <Input
                    id="reset-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm your new password"
                    required
                    minLength={12}
                  />
                </div>
              )}
              {mode === "request" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMode("reset")}
                  className="w-full"
                  disabled={hasApprovedRequest === false}
                >
                  {hasApprovedRequest === false ? "Request pending approval" : "I have an approved request, set password"}
                </Button>
              )}
              {mode !== "request" && mode !== "admin" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMode("request")}
                  className="w-full"
                >
                  Request password change (needs admin approval)
                </Button>
              )}
              {mode !== "request" && mode !== "admin" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAdminMode(true)}
                  className="w-full"
                >
                  Reset another user's password (Global Admin)
                </Button>
              )}
              {mode === "admin" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setAdminMode(false)}
                  className="w-full"
                >
                  Switch to self-reset
                </Button>
              )}
              {error && (
                <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive" role="alert">
                  {error}
                </p>
              )}
              {success && (
                <p className="rounded-md border border-success/40 bg-success/10 px-3 py-2 text-sm text-success" role="status">
                  {success}
                </p>
              )}
              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Processing..." : mode === "request" ? "Submit Request" : "Reset Password"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {mode !== "admin" && (
          <p className="text-center text-sm text-muted-foreground">
            Already have a password?{" "}
            <Link to="/login" className="font-medium text-primary underline">
              Sign in
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Link } from "react-router-dom";
import { apiJson, apiRequest } from "@/lib/api";
import {
  Plus,
  Edit,
  Trash2,
  Users as UsersIcon,
  UserPlus,
  UserCheck,
  KeyRound,
  ShieldCheck,
  Check,
  X,
  Clock,
} from "lucide-react";

const API = "";

// Internal login tiers assigned at sign-in when no explicit role grant
// (Access & Roles) exists. Legacy free-text values are kept selectable.
const ROLE_OPTIONS = [
  { value: "global_admin", label: "Global Admin (Tier 1)" },
  { value: "super_admin", label: "Super Admin (Tier 2)" },
  { value: "system_admin", label: "System Admin (Tier 3)" },
  { value: "standard_admin", label: "Standard Admin (delegated)" },
  { value: "standard_user", label: "Standard User (base)" },
  { value: "partner", label: "Partner account (partner sign-in only)" },
];

interface User {
  id: number;
  email: string;
  name: string;
  department: string | null;
  role: string | null;
  is_active: boolean;
  has_password?: boolean;
  must_change_password?: boolean;
  created_at: string;
}

interface Subscription {
  id: number;
  product: string;
  tier: string;
}

interface Assignment {
  id: number;
  user_id: number;
  subscription_id: number;
  assigned_at: string;
  is_active: boolean;
}

interface PasswordChangeRequest {
  id: number;
  user_id: number;
  requested_by: string;
  reason: string | null;
  status: string;
  approved_by: string | null;
  approved_at: string | null;
  requested_at: string;
}

async function getErrorMessage(response: Response, fallback: string) {
  const body = await response.json().catch(() => null);
  return typeof body?.detail === "string" ? body.detail : fallback;
}

export function Users() {
  const [users, setUsers] = useState<User[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState({ email: "", name: "", department: "", role: "", password: "" });
  const [assignForm, setAssignForm] = useState({ userId: "", subscriptionId: "" });
  const [userError, setUserError] = useState("");
  const [assignmentError, setAssignmentError] = useState("");
  const [savingUser, setSavingUser] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState(false);
  const [passwordRequests, setPasswordRequests] = useState<PasswordChangeRequest[]>([]);
  const [savingRequest, setSavingRequest] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [usersData, subscriptionsData] = await Promise.all([
          apiJson<User[]>("/api/users"),
          apiJson<Subscription[]>("/api/subscriptions"),
        ]);
        if (!Array.isArray(usersData) || !Array.isArray(subscriptionsData)) throw new Error("Users or subscriptions API returned an invalid collection.");
        let requestsData: PasswordChangeRequest[] = [];
        try { requestsData = await apiJson<PasswordChangeRequest[]>("/api/users/password-change-requests?status=pending"); }
        catch (error) { if (error instanceof Error && !error.message.includes("403")) throw error; }
        if (!cancelled) {
          setUsers(usersData);
          setSubscriptions(subscriptionsData);
          setPasswordRequests(Array.isArray(requestsData) ? requestsData : []);
          setLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setUserError(err instanceof Error ? err.message : "Failed to load users.");
          setLoading(false);
        }
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const fetchAssignments = async () => {
    try {
      const data = await apiJson<Assignment[]>(`/api/users/assignments`);
      if (Array.isArray(data)) {
        setAssignments(data);
        return;
      }

      // Support older backend instances that only expose per-user assignments.
      const perUser = await Promise.all(
        users.map(async (user) => {
          try { return await apiJson<Assignment[]>(`/api/users/${user.id}/assignments`); }
          catch { return []; }
        })
      );
      setAssignments(perUser.flat());
    } catch (e) {
      setAssignmentError(e instanceof Error ? e.message : "Unable to load assignments.");
    }
  };

  useEffect(() => { fetchAssignments(); }, [users]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserError("");
    setSavingUser(true);
    const url = editing ? `${API}/api/users/${editing.id}` : `${API}/api/users`;
    const method = editing ? "PATCH" : "POST";
    try {
      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email.trim(),
          name: form.name.trim(),
          department: form.department.trim() || null,
          role: form.role.trim() || null,
          password: form.password?.trim() ? form.password : undefined,
        }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response, "Unable to save user."));

      setUsers(await apiJson<User[]>(`/api/users`));
      setShowDialog(false);
      setForm({ email: "", name: "", department: "", role: "", password: "" });
      setEditing(null);
    } catch (error) {
      setUserError(error instanceof Error ? error.message : "Unable to save user.");
    } finally {
      setSavingUser(false);
    }
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssignmentError("");
    if (!assignForm.userId || !assignForm.subscriptionId) {
      setAssignmentError("Select both a user and a subscription.");
      return;
    }

    setSavingAssignment(true);
    try {
      const response = await fetch(`/api/users/${assignForm.userId}/assignments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_id: Number(assignForm.userId), subscription_id: Number(assignForm.subscriptionId) }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response, "Unable to assign subscription."));
      setAssignForm({ userId: "", subscriptionId: "" });
      await fetchAssignments();
    } catch (error) {
      setAssignmentError(error instanceof Error ? error.message : "Unable to assign subscription.");
    } finally {
      setSavingAssignment(false);
    }
  };

  const handleRevoke = async (assignmentId: number) => {
    if (!confirm("Revoke this assignment?")) return;
    try {
      await apiRequest(`/api/assignments/${assignmentId}`, { method: "DELETE" });
      await fetchAssignments();
    } catch (error) {
      setAssignmentError(error instanceof Error ? error.message : "Unable to revoke assignment.");
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this user?")) return;
    try {
      await apiRequest(`/api/users/${id}`, { method: "DELETE" });
      setUsers(await apiJson<User[]>(`/api/users`));
    } catch (error) {
      setUserError(error instanceof Error ? error.message : "Unable to delete user.");
    }
  };

  const handleResetPassword = async (id: number, email: string) => {
    const newPassword = prompt(`Enter a new temporary password for ${email} (min. 12 characters):`);
    if (!newPassword) return;
    if (newPassword.length < 12) {
      setUserError("Password must be at least 12 characters.");
      return;
    }
    try {
      const response = await fetch(`/api/users/${id}/reset-password`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response, "Unable to reset password."));
      setUserError("");
      setUsers(await apiJson<User[]>(`/api/users`));
    } catch (error) {
      setUserError(error instanceof Error ? error.message : "Unable to reset password.");
    }
  };

  const handleApproveRejectRequest = async (requestId: number, action: "approve" | "reject") => {
    if (!confirm(`Are you sure you want to ${action} this password change request?`)) return;
    setSavingRequest(true);
    try {
      const response = await fetch(`/api/users/password-change-requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!response.ok) throw new Error(await getErrorMessage(response, `Unable to ${action} request.`));
      setPasswordRequests(prev => prev.filter(r => r.id !== requestId));
    } catch (error) {
      setUserError(error instanceof Error ? error.message : `Unable to ${action} request.`);
    } finally {
      setSavingRequest(false);
    }
  };

  const getStatusBadge = (active: boolean) => active ? "default" : "secondary";

  return (
    <div className="min-w-0 space-y-6">
      {loading && (
        <div className="flex items-center justify-center h-64 text-muted-foreground">
          Loading users…
        </div>
      )}
      {!loading && (
        <>
        {userError && <p className="rounded border border-destructive/30 p-3 text-sm text-destructive" role="alert">{userError}</p>}
        {assignmentError && <p className="rounded border border-destructive/30 p-3 text-sm text-destructive" role="alert">{assignmentError}</p>}
        <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">User Management</h1>
          <p className="text-muted-foreground mt-1">Manage users and their LLM subscription assignments</p>
        </div>
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogTrigger asChild>
            <Button onClick={() => { setEditing(null); setUserError(""); setForm({ email: "", name: "", department: "", role: "", password: "" }); setShowDialog(true); }}>
              <Plus className="mr-2 h-4 w-4" />
              Add User
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Edit User" : "Add User"}</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit}>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Name</label>
                    <Input value={form.name} onChange={e => setForm({...form, name: e.target.value})} placeholder="John Doe" required />
                  </div>
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Email</label>
                    <Input type="email" value={form.email} onChange={e => setForm({...form, email: e.target.value})} placeholder="john@company.com" required />
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Department</label>
                    <Input value={form.department} onChange={e => setForm({...form, department: e.target.value})} placeholder="Engineering" />
                  </div>
                  <div className="grid gap-2">
                    <label className="text-sm font-medium">Role / login tier</label>
                    <Select value={form.role || "none"} onValueChange={v => setForm({...form, role: v === "none" ? "" : v})}>
                      <SelectTrigger><SelectValue placeholder="Select role" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No tier (standard user)</SelectItem>
                        {form.role && !ROLE_OPTIONS.some(o => o.value === form.role) && (
                          <SelectItem value={form.role}>{form.role} (legacy)</SelectItem>
                        )}
                        {ROLE_OPTIONS.map(option => (
                          <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Password</label>
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={form.password || ""}
                    onChange={e => setForm({...form, password: e.target.value})}
                    placeholder={editing ? "Leave blank to keep current password" : "Set a login password (min. 8 characters)"}
                    required={!editing}
                    minLength={8}
                  />
                  <p className="text-xs text-muted-foreground">
                    {editing
                      ? "Only set a new password to rotate this user's sign-in password."
                      : "This password lets the user sign in with their email. It is stored only as a hash."}
                  </p>
                </div>
              </div>
              {userError && <p className="text-sm text-destructive" role="alert">{userError}</p>}
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => { setShowDialog(false); setForm({ email: "", name: "", department: "", role: "", password: "" }); }}>Cancel</Button>
                <Button type="submit" disabled={savingUser}>{savingUser ? "Saving..." : editing ? "Save" : "Add"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid min-w-0 grid-cols-12 gap-6">
        <Card className="col-span-12 min-w-0">
          <CardHeader>
            <CardTitle>Users</CardTitle>
          </CardHeader>
          <CardContent className="min-w-0">
            {users.length > 0 ? (
              <Table className="min-w-[1080px] whitespace-nowrap">
                <TableHeader>
                  <TableRow>
                    <TableHead className="whitespace-nowrap">Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Password login</TableHead>
                    <TableHead>Force reset</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Assignments</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map(user => {
                    const userAssignments = assignments.filter(a => a.user_id === user.id && a.is_active);
                    return (
                      <TableRow key={user.id}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>{user.department || "—"}</TableCell>
                        <TableCell>{user.role || "—"}</TableCell>
                        <TableCell><Badge variant={user.has_password ? "default" : "secondary"}>{user.has_password ? "Set" : "Not set"}</Badge></TableCell>
                        <TableCell><Badge variant={user.must_change_password ? "destructive" : "secondary"}>{user.must_change_password ? "Yes" : "No"}</Badge></TableCell>
                        <TableCell><Badge variant={getStatusBadge(user.is_active)}>{user.is_active ? "Active" : "Inactive"}</Badge></TableCell>
                        <TableCell>{userAssignments.length}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="icon" onClick={() => { setEditing(user); setUserError(""); setForm(user); setShowDialog(true); }} title="Edit">
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleResetPassword(user.id, user.email)} title="Reset password" className="text-orange-600 hover:text-orange-700">
                              <KeyRound className="h-4 w-4" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={() => handleDelete(user.id)} title="Delete" className="text-red-600 hover:text-red-700">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8">
                <UsersIcon className="h-12 w-12 text-muted-foreground/50 mx-auto mb-4" />
                <p className="text-muted-foreground mb-4">No users configured</p>
                <Button onClick={() => { setEditing(null); setUserError(""); setForm({ email: "", name: "", department: "", role: "", password: "" }); setShowDialog(true); }}>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Add Your First User
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="col-span-12 min-w-0 lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Assign Subscription</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAssign}>
              <div className="grid gap-4">
                <div className="grid gap-2">
                  <label className="text-sm font-medium">User</label>
                  <Select value={assignForm.userId} onValueChange={v => setAssignForm({...assignForm, userId: v})}>
                    <SelectTrigger><SelectValue placeholder="Select user" /></SelectTrigger>
                    <SelectContent>
                      {users.map(u => <SelectItem key={u.id} value={u.id.toString()}>{u.name} ({u.email})</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {!users.length && <p className="text-sm text-muted-foreground">Add a user before assigning a subscription.</p>}
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Subscription</label>
                  <Select value={assignForm.subscriptionId} onValueChange={v => setAssignForm({...assignForm, subscriptionId: v})}>
                    <SelectTrigger><SelectValue placeholder="Select subscription" /></SelectTrigger>
                    <SelectContent>
                      {subscriptions.map(s => <SelectItem key={s.id} value={s.id.toString()}>{s.product} ({s.tier})</SelectItem>)}
                    </SelectContent>
                  </Select>
                  {!subscriptions.length && <p className="text-sm text-muted-foreground">No subscriptions are configured. <Link className="underline" to="/subscriptions">Add a subscription</Link> first.</p>}
                </div>
                {assignmentError && <p className="text-sm text-destructive" role="alert">{assignmentError}</p>}
                <Button type="submit" className="w-full" disabled={!users.length || !subscriptions.length || savingAssignment}>
                  <UserCheck className="mr-2 h-4 w-4" />
                  {savingAssignment ? "Assigning..." : "Assign Subscription"}
                </Button>
              </div>
            </form>

            <div className="mt-6">
              <h4 className="font-medium mb-3">Current Assignments</h4>
              {assignments.some(assignment => assignment.is_active) ? (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Subscription</TableHead>
                      <TableHead>Assigned</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignments.filter(a => a.is_active).map(a => (
                      <TableRow key={a.id}>
                        <TableCell>{users.find(user => user.id === a.user_id)?.name || "Unknown user"}</TableCell>
                        <TableCell>
                          {(() => {
                            const subscription = subscriptions.find(item => item.id === a.subscription_id);
                            return subscription ? `${subscription.product} (${subscription.tier})` : "Unknown subscription";
                          })()}
                        </TableCell>
                        <TableCell>{new Date(a.assigned_at).toLocaleDateString()}</TableCell>
                        <TableCell>
                          <Button variant="ghost" size="icon" onClick={() => handleRevoke(a.id)} title="Revoke" className="text-red-600 hover:text-red-700">
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              ) : (
                <p className="text-muted-foreground text-center py-4">No assignments yet</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="col-span-12 min-w-0 lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Password Change Requests</CardTitle>
            <Badge variant={passwordRequests.length > 0 ? "destructive" : "secondary"}>
              {passwordRequests.length} pending
            </Badge>
          </CardHeader>
          <CardContent>
            {passwordRequests.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {passwordRequests.map(req => (
                    <TableRow key={req.id}>
                      <TableCell className="font-medium">{req.requested_by}</TableCell>
                      <TableCell>{req.reason || "—"}</TableCell>
                      <TableCell>{new Date(req.requested_at).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleApproveRejectRequest(req.id, "approve")}
                            disabled={savingRequest}
                            className="text-success-600 hover:text-success-700"
                          >
                            <Check className="h-4 w-4" /> Approve
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleApproveRejectRequest(req.id, "reject")}
                            disabled={savingRequest}
                            className="text-destructive hover:text-destructive"
                          >
                            <X className="h-4 w-4" /> Reject
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-muted-foreground text-center py-4">
                <Clock className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
                No pending password change requests.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
      </>)}
    </div>
  );
}

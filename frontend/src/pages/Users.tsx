import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Plus,
  Edit,
  Trash2,
  Users as UsersIcon,
  UserPlus,
  UserCheck,
} from "lucide-react";

const API = "";

interface User {
  id: number;
  email: string;
  name: string;
  department: string | null;
  role: string | null;
  is_active: boolean;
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
  subscription: Subscription;
  assigned_at: string;
}

export function Users() {
  const [users, setUsers] = useState<User[]>([]);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState({ email: "", name: "", department: "", role: "" });
  const [assignForm, setAssignForm] = useState({ userId: "", subscriptionId: "" });

  useEffect(() => {
    fetch(`/api/users`).then(r => r.json()).then(setUsers);
    fetch(`/api/subscriptions`).then(r => r.json()).then(setSubscriptions);
  }, []);

  const fetchAssignments = async () => {
    try {
      const res = await fetch(`/api/users/assignments`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setAssignments(data);
          return;
        }
      }

      // Support older backend instances that only expose per-user assignments.
      const perUser = await Promise.all(
        users.map(async (user) => {
          const userRes = await fetch(`/api/users/${user.id}/assignments`);
          return userRes.ok ? userRes.json() : [];
        })
      );
      setAssignments(perUser.flat());
    } catch (e) {
      console.error(e);
      setAssignments([]);
    }
  };

  useEffect(() => { fetchAssignments(); }, [users]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editing ? `${API}/api/users/${editing.id}` : `${API}/api/users`;
    const method = editing ? "PATCH" : "POST";
    await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setShowDialog(false);
    setForm({ email: "", name: "", department: "", role: "" });
    setEditing(null);
    const res = await fetch(`/api/users`);
    setUsers(await res.json());
  };

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`/api/users/${assignForm.userId}/assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: Number(assignForm.userId), subscription_id: Number(assignForm.subscriptionId) })
    });
    setAssignForm({ userId: "", subscriptionId: "" });
    fetchAssignments();
  };

  const handleRevoke = async (assignmentId: number) => {
    if (!confirm("Revoke this assignment?")) return;
    await fetch(`/api/assignments/${assignmentId}`, { method: "DELETE" });
    fetchAssignments();
  };

  const handleDelete = async (id: number) => {
    if (!confirm("Delete this user?")) return;
    await fetch(`/api/users/${id}`, { method: "DELETE" });
    const res = await fetch(`/api/users`);
    setUsers(await res.json());
  };

  const getStatusBadge = (active: boolean) => active ? "default" : "secondary";

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">User Management</h1>
          <p className="text-muted-foreground mt-1">Manage users and their LLM subscription assignments</p>
        </div>
        <Dialog open={showDialog} onOpenChange={setShowDialog}>
          <DialogTrigger asChild>
            <Button onClick={() => { setEditing(null); setForm({ email: "", name: "", department: "", role: "" }); setShowDialog(true); }}>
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
                    <label className="text-sm font-medium">Role</label>
                    <Input value={form.role} onChange={e => setForm({...form, role: e.target.value})} placeholder="Developer" />
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" type="button" onClick={() => { setShowDialog(false); setForm({ email: "", name: "", department: "", role: "" }); }}>Cancel</Button>
                <Button type="submit">{editing ? "Save" : "Add"}</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Users</CardTitle>
          </CardHeader>
          <CardContent>
            {users.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Assignments</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map(user => {
                    const userAssignments = assignments.filter(a => a.user_id === user.id);
                    return (
                      <TableRow key={user.id}>
                        <TableCell className="font-medium">{user.name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>{user.department || "—"}</TableCell>
                        <TableCell>{user.role || "—"}</TableCell>
                        <TableCell><Badge variant={getStatusBadge(user.is_active)}>{user.is_active ? "Active" : "Inactive"}</Badge></TableCell>
                        <TableCell>{userAssignments.length}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Button variant="ghost" size="icon" onClick={() => { setEditing(user); setForm(user); setShowDialog(true); }} title="Edit">
                              <Edit className="h-4 w-4" />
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
                <Button onClick={() => { setEditing(null); setForm({ email: "", name: "", department: "", role: "" }); setShowDialog(true); }}>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Add Your First User
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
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
                </div>
                <div className="grid gap-2">
                  <label className="text-sm font-medium">Subscription</label>
                  <Select value={assignForm.subscriptionId} onValueChange={v => setAssignForm({...assignForm, subscriptionId: v})}>
                    <SelectTrigger><SelectValue placeholder="Select subscription" /></SelectTrigger>
                    <SelectContent>
                      {subscriptions.map(s => <SelectItem key={s.id} value={s.id.toString()}>{s.product} ({s.tier})</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" className="w-full">
                  <UserCheck className="mr-2 h-4 w-4" />
                  Assign Subscription
                </Button>
              </div>
            </form>

            <div className="mt-6">
              <h4 className="font-medium mb-3">Current Assignments</h4>
              {assignments.length > 0 ? (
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
                    {assignments.map(a => (
                      <TableRow key={a.id}>
                        <TableCell>{a.subscription?.product || "Unknown"}</TableCell>
                        <TableCell>{a.subscription?.tier || "Unknown"}</TableCell>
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
      </div>
    </div>
  );
}

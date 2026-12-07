import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, Link, NavLink } from "react-router-dom";
import "./styles.css";

const API = "http://127.0.0.1:8001";

function Metric({ label, value, icon }) {
  return (
    <article className="metric">
      <div className="metric-header">
        <span>{label}</span>
        {icon && <span className="metric-icon">{icon}</span>}
      </div>
      <strong>{value}</strong>
    </article>
  );
}

function StatusBadge({ status, label }) {
  const colors = {
    online: { bg: "#e8f5e9", border: "#c8e6c9", text: "#2e7d32", dot: "#4caf50" },
    offline: { bg: "#ffebee", border: "#ffcdd2", text: "#c62828", dot: "#f44336" },
    active: { bg: "#e8f5e9", border: "#c8e6c9", text: "#2e7d32", dot: "#4caf50" },
    expired: { bg: "#ffebee", border: "#ffcdd2", text: "#c62828", dot: "#f44336" },
    pending_renewal: { bg: "#fff3e0", border: "#ffe0b2", text: "#e65100", dot: "#ff9800" },
    cancelled: { bg: "#f5f5f5", border: "#e0e0e0", text: "#616161", dot: "#9e9e9e" },
    available: { bg: "#e8f5e9", border: "#c8e6c9", text: "#2e7d32", dot: "#4caf50" },
    downloading: { bg: "#e3f2fd", border: "#bbdefb", text: "#1565c0", dot: "#2196f3" },
    updating: { bg: "#e3f2fd", border: "#bbdefb", text: "#1565c0", dot: "#2196f3" },
    error: { bg: "#ffebee", border: "#ffcdd2", text: "#c62828", dot: "#f44336" },
    deprecated: { bg: "#f5f5f5", border: "#e0e0e0", text: "#616161", dot: "#9e9e9e" },
    unknown: { bg: "#f5f5f5", border: "#e0e0e0", text: "#616161", dot: "#9e9e9e" },
    info: { bg: "#e3f2fd", border: "#bbdefb", text: "#1565c0", dot: "#2196f3" },
    warning: { bg: "#fff3e0", border: "#ffe0b2", text: "#e65100", dot: "#ff9800" },
    critical: { bg: "#ffebee", border: "#ffcdd2", text: "#c62828", dot: "#f44336" },
  };
  const c = colors[status] || colors.unknown;
  return (
    <span className="badge" style={{ background: c.bg, borderColor: c.border, color: c.text }}>
      <i style={{ background: c.dot }} />
      {label || status}
    </span>
  );
}

function Table({ headers, rows, keyField = "id", emptyMessage = "No data" }) {
  if (!rows.length) {
    return <p className="empty">{emptyMessage}</p>;
  }
  return (
    <div className="table-wrapper">
      <table className="table">
        <thead>
          <tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row[keyField]}>
              {headers.map((h) => (
                <td key={h}>{row[h] || row[h.toLowerCase().replace(/\s+/g, "_")] || "-"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PageHeader({ title, subtitle, actions }) {
  return (
    <header className="page-header">
      <div>
        <p className="eyebrow">Operations workspace</p>
        <h1>{title}</h1>
        {subtitle && <p className="subtitle">{subtitle}</p>}
      </div>
      <div className="header-actions">{actions}</div>
    </header>
  );
}

function Button({ children, onClick, variant = "primary", disabled, className = "" }) {
  const base = "btn";
  const variants = {
    primary: "btn-primary",
    secondary: "btn-secondary",
    danger: "btn-danger",
    ghost: "btn-ghost",
  };
  return (
    <button className={`${base} ${variants[variant]} ${className}`} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function Input({ value, onChange, placeholder, type = "text", ...props }) {
  return (
    <input
      className="input"
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      type={type}
      {...props}
    />
  );
}

function Select({ value, onChange, options, placeholder, ...props }) {
  return (
    <select className="input" value={value} onChange={onChange} {...props}>
      <option value="" disabled>{placeholder}</option>
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

function Modal({ isOpen, onClose, title, children, size = "md" }) {
  if (!isOpen) return null;
  const sizes = { sm: "modal-sm", md: "modal-md", lg: "modal-lg", xl: "modal-xl" };
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className={`modal ${sizes[size]}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{title}</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

function Dashboard() {
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    fetch(`${API}/api/dashboard`)
      .then((res) => res.json())
      .then(setSummary)
      .catch(() => setSummary({ monthly_cost: 0, seat_utilization: 0, subscription_count: 0, ollama_status: "unknown", total_models: 0, total_servers: 0, active_alerts: 0, total_users: 0 }));
  }, []);

  return (
    <section>
      <PageHeader title="Dashboard" subtitle="Overview of LLM governance metrics" />
      <div className="metrics-grid">
        <Metric label="Monthly Cost" value={`$${summary?.monthly_cost?.toLocaleString() || 0}`} icon="$" />
        <Metric label="Seat Utilization" value={`${summary?.seat_utilization || 0}%`} icon="%" />
        <Metric label="Subscriptions" value={summary?.subscription_count || 0} icon="📋" />
        <Metric label="Local Models" value={summary?.total_models || 0} icon="🤖" />
        <Metric label="Ollama Servers" value={summary?.total_servers || 0} icon="🖥️" />
        <Metric label="Active Alerts" value={summary?.active_alerts || 0} icon="⚠️" />
        <Metric label="Total Users" value={summary?.total_users || 0} icon="👥" />
        <Metric label="Ollama Status" value={<StatusBadge status={summary?.ollama_status} />} />
      </div>

      <div className="dashboard-sections">
        <section className="panel">
          <div className="panel-heading"><h2>Quick Actions</h2></div>
          <div className="action-buttons">
            <Button variant="primary">Add Subscription</Button>
            <Button variant="secondary">Register Ollama Server</Button>
            <Button variant="secondary">Add Platform</Button>
            <Button variant="secondary">Invite User</Button>
          </div>
        </section>
        <section className="panel">
          <div className="panel-heading"><h2>Recent Activity</h2></div>
          <p className="empty">No recent activity</p>
        </section>
      </div>
    </section>
  );
}

function OllamaServers() {
  const [servers, setServers] = useState([]);
  const [models, setModels] = useState({});
  const [showModal, setShowModal] = useState(false);
  const [editingServer, setEditingServer] = useState(null);
  const [form, setForm] = useState({ name: "", url: "", description: "" });

  const fetchServers = async () => {
    const res = await fetch(`${API}/api/ollama/servers`);
    const data = await res.json();
    setServers(data);
    for (const server of data) {
      const modelsRes = await fetch(`${API}/api/ollama/servers/${server.id}/models`);
      const modelsData = await modelsRes.json();
      setModels((prev) => ({ ...prev, [server.id]: modelsData }));
    }
  };

  useEffect(() => { fetchServers(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const url = editingServer ? `${API}/api/ollama/servers/${editingServer.id}` : `${API}/api/ollama/servers`;
    const method = editingServer ? "PATCH" : "POST";
    await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setShowModal(false);
    setForm({ name: "", url: "", description: "" });
    setEditingServer(null);
    fetchServers();
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this server?")) return;
    await fetch(`${API}/api/ollama/servers/${id}`, { method: "DELETE" });
    fetchServers();
  };

  const handleSync = async (server) => {
    await fetch(`${API}/api/ollama/servers/${server.id}/sync`, { method: "POST" });
    fetchServers();
  };

  return (
    <section>
      <PageHeader
        title="Ollama Servers"
        subtitle="Manage self-hosted LLM servers and models"
        actions={<Button onClick={() => { setEditingServer(null); setForm({ name: "", url: "", description: "" }); setShowModal(true); }}>Add Server</Button>}
      />
      <div className="grid">
        {servers.map((server) => (
          <article key={server.id} className="panel server-card">
            <div className="panel-heading">
              <div>
                <h2>{server.name}</h2>
                <StatusBadge status={server.is_active ? "active" : "offline"} />
              </div>
              <div className="server-actions">
                <Button variant="ghost" size="sm" onClick={() => handleSync(server)}>Sync Models</Button>
                <Button variant="ghost" size="sm" onClick={() => { setEditingServer(server); setForm(server); setShowModal(true); }}>Edit</Button>
                <Button variant="danger" size="sm" onClick={() => handleDelete(server.id)}>Delete</Button>
              </div>
            </div>
            <div className="server-info">
              <p><strong>URL:</strong> {server.url}</p>
              {server.description && <p><strong>Description:</strong> {server.description}</p>}
              <p><strong>Models:</strong> {models[server.id]?.length || 0}</p>
              {server.gpu_info && <p><strong>GPU:</strong> {JSON.stringify(server.gpu_info)}</p>}
            </div>
            <div className="model-list">
              <h4>Models</h4>
              {models[server.id]?.length ? (
                <div className="table-wrapper">
                  <table className="table">
                    <thead><tr><th>Name</th><th>Tag</th><th>Size</th><th>Parameters</th><th>Quantization</th><th>Status</th></tr></thead>
                    <tbody>
                      {models[server.id].map((model) => (
                        <tr key={model.id}>
                          <td>{model.name}</td>
                          <td>{model.tag || "latest"}</td>
                          <td>{model.size_bytes ? `${(model.size_bytes / 1e9).toFixed(2)} GB` : "-"}</td>
                          <td>{model.parameter_size || "-"}</td>
                          <td>{model.quantization_level || "-"}</td>
                          <td><StatusBadge status={model.status} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="empty">No models synced yet. Click "Sync Models" to fetch.</p>
              )}
            </div>
          </article>
        ))}
        {!servers.length && (
          <div className="empty-state">
            <p>No Ollama servers configured.</p>
            <Button onClick={() => { setEditingServer(null); setForm({ name: "", url: "", description: "" }); setShowModal(true); }}>Add Your First Server</Button>
          </div>
        )}
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editingServer ? "Edit Server" : "Add Ollama Server"}>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Name</label>
            <Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Local Ollama" required />
          </div>
          <div className="form-group">
            <label>URL</label>
            <Input value={form.url} onChange={(e) => setForm({...form, url: e.target.value})} placeholder="http://localhost:11434" required />
          </div>
          <div className="form-group">
            <label>Description</label>
            <Input value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} placeholder="Optional description" />
          </div>
          <div className="modal-footer">
            <Button variant="secondary" type="button" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">{editingServer ? "Save" : "Add"}</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function Platforms() {
  const [platforms, setPlatforms] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ platform: "", account_name: "", endpoint_url: "", region: "" });

  const PLATFORM_OPTIONS = [
    { value: "ollama", label: "Ollama (Self-hosted)" },
    { value: "azure_openai", label: "Azure OpenAI" },
    { value: "microsoft_365_copilot", label: "Microsoft 365 Copilot" },
    { value: "openai", label: "OpenAI" },
    { value: "anthropic", label: "Anthropic" },
    { value: "google_vertex", label: "Google Vertex AI" },
    { value: "aws_bedrock", label: "AWS Bedrock" },
    { value: "huggingface", label: "Hugging Face" },
    { value: "custom", label: "Custom" },
  ];

  useEffect(() => {
    fetch(`${API}/api/platforms`).then((r) => r.json()).then(setPlatforms);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const url = editing ? `${API}/api/platforms/${editing.id}` : `${API}/api/platforms`;
    const method = editing ? "PATCH" : "POST";
    await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setShowModal(false);
    setForm({ platform: "", account_name: "", endpoint_url: "", region: "" });
    setEditing(null);
    const res = await fetch(`${API}/api/platforms`);
    setPlatforms(await res.json());
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this platform?")) return;
    await fetch(`${API}/api/platforms/${id}`, { method: "DELETE" });
    const res = await fetch(`${API}/api/platforms`);
    setPlatforms(await res.json());
  };

  return (
    <section>
      <PageHeader
        title="LLM Platforms"
        subtitle="Configure paid and self-hosted LLM platforms"
        actions={<Button onClick={() => { setEditing(null); setForm({ platform: "", account_name: "", endpoint_url: "", region: "" }); setShowModal(true); }}>Add Platform</Button>}
      />
      <div className="grid">
        {platforms.map((p) => (
          <article key={p.id} className="panel platform-card">
            <div className="panel-heading">
              <div>
                <h2>{p.account_name}</h2>
                <StatusBadge status={p.is_active ? "active" : "offline"} label={p.platform} />
              </div>
              <div>
                <Button variant="ghost" size="sm" onClick={() => { setEditing(p); setForm(p); setShowModal(true); }}>Edit</Button>
                <Button variant="danger" size="sm" onClick={() => handleDelete(p.id)}>Delete</Button>
              </div>
            </div>
            <div className="platform-info">
              <p><strong>Platform:</strong> {p.platform}</p>
              {p.endpoint_url && <p><strong>Endpoint:</strong> {p.endpoint_url}</p>}
              {p.region && <p><strong>Region:</strong> {p.region}</p>}
            </div>
          </article>
        ))}
        {!platforms.length && <div className="empty-state"><p>No platforms configured.</p><Button onClick={() => setShowModal(true)}>Add Platform</Button></div>}
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? "Edit Platform" : "Add Platform"}>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Platform</label>
            <Select value={form.platform} onChange={(e) => setForm({...form, platform: e.target.value})} options={PLATFORM_OPTIONS} placeholder="Select platform" required />
          </div>
          <div className="form-group">
            <label>Account Name</label>
            <Input value={form.account_name} onChange={(e) => setForm({...form, account_name: e.target.value})} placeholder="My Azure Account" required />
          </div>
          <div className="form-group">
            <label>Endpoint URL</label>
            <Input value={form.endpoint_url} onChange={(e) => setForm({...form, endpoint_url: e.target.value})} placeholder="https://my-resource.openai.azure.com" />
          </div>
          <div className="form-group">
            <label>Region</label>
            <Input value={form.region} onChange={(e) => setForm({...form, region: e.target.value})} placeholder="eastus" />
          </div>
          <div className="modal-footer">
            <Button variant="secondary" type="button" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">{editing ? "Save" : "Add"}</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function Subscriptions() {
  const [subscriptions, setSubscriptions] = useState([]);
  const [platforms, setPlatforms] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ platform_id: "", product: "", tier: "", seats_entitled: 0, seats_active: 0, monthly_cost: 0, currency: "USD", renewal_date: "", billing_cycle: "monthly", notes: "" });

  useEffect(() => {
    fetch(`${API}/api/subscriptions`).then((r) => r.json()).then(setSubscriptions);
    fetch(`${API}/api/platforms`).then((r) => r.json()).then(setPlatforms);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const data = { ...form, platform_id: Number(form.platform_id), seats_entitled: Number(form.seats_entitled), seats_active: Number(form.seats_active), monthly_cost: Number(form.monthly_cost) };
    const url = editing ? `${API}/api/subscriptions/${editing.id}` : `${API}/api/subscriptions`;
    const method = editing ? "PATCH" : "POST";
    await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
    setShowModal(false);
    setForm({ platform_id: "", product: "", tier: "", seats_entitled: 0, seats_active: 0, monthly_cost: 0, currency: "USD", renewal_date: "", billing_cycle: "monthly", notes: "" });
    setEditing(null);
    const res = await fetch(`${API}/api/subscriptions`);
    setSubscriptions(await res.json());
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this subscription?")) return;
    await fetch(`${API}/api/subscriptions/${id}`, { method: "DELETE" });
    const res = await fetch(`${API}/api/subscriptions`);
    setSubscriptions(await res.json());
  };

  return (
    <section>
      <PageHeader
        title="Subscriptions"
        subtitle="Track paid LLM subscriptions and license utilization"
        actions={<Button onClick={() => { setEditing(null); setForm({ platform_id: "", product: "", tier: "", seats_entitled: 0, seats_active: 0, monthly_cost: 0, currency: "USD", renewal_date: "", billing_cycle: "monthly", notes: "" }); setShowModal(true); }}>Add Subscription</Button>}
      />
      <div className="table-wrapper">
        <table className="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Platform</th>
              <th>Tier</th>
              <th>Status</th>
              <th>Seats</th>
              <th>Utilization</th>
              <th>Monthly Cost</th>
              <th>Renewal</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {subscriptions.map((sub) => {
              const platform = platforms.find((p) => p.id === sub.platform_id);
              const utilization = sub.seats_entitled ? Math.round((sub.seats_active / sub.seats_entitled) * 100) : 0;
              return (
                <tr key={sub.id}>
                  <td><strong>{sub.product}</strong></td>
                  <td>{platform?.account_name || "Unknown"}</td>
                  <td>{sub.tier}</td>
                  <td><StatusBadge status={sub.status} /></td>
                  <td>{sub.seats_active} / {sub.seats_entitled}</td>
                  <td>{utilization}%</td>
                  <td>${sub.monthly_cost.toLocaleString()}</td>
                  <td>{sub.renewal_date || "-"}</td>
                  <td>
                    <Button variant="ghost" size="sm" onClick={() => { setEditing(sub); setForm({...sub, renewal_date: sub.renewal_date || ""}); setShowModal(true); }}>Edit</Button>
                    <Button variant="danger" size="sm" onClick={() => handleDelete(sub.id)}>Delete</Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? "Edit Subscription" : "Add Subscription"} size="lg">
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Platform</label>
              <Select value={form.platform_id} onChange={(e) => setForm({...form, platform_id: e.target.value})} options={platforms.map(p => ({value: p.id, label: p.account_name}))} placeholder="Select platform" required />
            </div>
            <div className="form-group">
              <label>Product</label>
              <Input value={form.product} onChange={(e) => setForm({...form, product: e.target.value})} placeholder="Azure OpenAI GPT-4" required />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Tier</label>
              <Input value={form.tier} onChange={(e) => setForm({...form, tier: e.target.value})} placeholder="Standard" required />
            </div>
            <div className="form-group">
              <label>Billing Cycle</label>
              <Select value={form.billing_cycle} onChange={(e) => setForm({...form, billing_cycle: e.target.value})} options={[{value: "monthly", label: "Monthly"}, {value: "annual", label: "Annual"}]} placeholder="Monthly" />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Seats Entitled</label>
              <Input type="number" value={form.seats_entitled} onChange={(e) => setForm({...form, seats_entitled: e.target.value})} placeholder="100" />
            </div>
            <div className="form-group">
              <label>Seats Active</label>
              <Input type="number" value={form.seats_active} onChange={(e) => setForm({...form, seats_active: e.target.value})} placeholder="72" />
            </div>
            <div className="form-group">
              <label>Monthly Cost</label>
              <Input type="number" step="0.01" value={form.monthly_cost} onChange={(e) => setForm({...form, monthly_cost: e.target.value})} placeholder="3000" />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Currency</label>
              <Input value={form.currency} onChange={(e) => setForm({...form, currency: e.target.value})} placeholder="USD" />
            </div>
            <div className="form-group">
              <label>Renewal Date</label>
              <Input type="date" value={form.renewal_date} onChange={(e) => setForm({...form, renewal_date: e.target.value})} />
            </div>
          </div>
          <div className="form-group">
            <label>Notes</label>
            <textarea className="input" value={form.notes} onChange={(e) => setForm({...form, notes: e.target.value})} placeholder="Contract details, notes..." rows={3} />
          </div>
          <div className="modal-footer">
            <Button variant="secondary" type="button" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">{editing ? "Save" : "Add"}</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function Users() {
  const [users, setUsers] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ email: "", name: "", department: "", role: "" });
  const [assignForm, setAssignForm] = useState({ userId: "", subscriptionId: "" });

  useEffect(() => {
    fetch(`${API}/api/users`).then((r) => r.json()).then(setUsers);
    fetch(`${API}/api/subscriptions`).then((r) => r.json()).then(setSubscriptions);
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const url = editing ? `${API}/api/users/${editing.id}` : `${API}/api/users`;
    const method = editing ? "PATCH" : "POST";
    await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    setShowModal(false);
    setForm({ email: "", name: "", department: "", role: "" });
    setEditing(null);
    const res = await fetch(`${API}/api/users`);
    setUsers(await res.json());
  };

  const handleAssign = async (e) => {
    e.preventDefault();
    await fetch(`${API}/api/users/${assignForm.userId}/assignments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: Number(assignForm.userId), subscription_id: Number(assignForm.subscriptionId) })
    });
    setAssignForm({ userId: "", subscriptionId: "" });
    const res = await fetch(`${API}/api/users`);
    setUsers(await res.json());
  };

  return (
    <section>
      <PageHeader
        title="User Management"
        subtitle="Manage users and their LLM subscription assignments"
        actions={<Button onClick={() => { setEditing(null); setForm({ email: "", name: "", department: "", role: "" }); setShowModal(true); }}>Add User</Button>}
      />
      <div className="grid">
        <article className="panel">
          <div className="panel-heading"><h2>Users</h2></div>
          <div className="table-wrapper">
            <table className="table">
              <thead><tr><th>Name</th><th>Email</th><th>Department</th><th>Role</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>{user.department || "-"}</td>
                    <td>{user.role || "-"}</td>
                    <td><StatusBadge status={user.is_active ? "active" : "offline"} /></td>
                    <td>
                      <Button variant="ghost" size="sm" onClick={() => { setEditing(user); setForm(user); setShowModal(true); }}>Edit</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
        <article className="panel">
          <div className="panel-heading"><h2>Assign Subscription</h2></div>
          <form onSubmit={handleAssign}>
            <div className="form-group">
              <label>User</label>
              <Select value={assignForm.userId} onChange={(e) => setAssignForm({...assignForm, userId: e.target.value})} options={users.map(u => ({value: u.id, label: `${u.name} (${u.email})`}))} placeholder="Select user" required />
            </div>
            <div className="form-group">
              <label>Subscription</label>
              <Select value={assignForm.subscriptionId} onChange={(e) => setAssignForm({...assignForm, subscriptionId: e.target.value})} options={subscriptions.map(s => ({value: s.id, label: `${s.product} (${s.tier})`}))} placeholder="Select subscription" required />
            </div>
            <Button type="submit">Assign</Button>
          </form>
        </article>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title={editing ? "Edit User" : "Add User"}>
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label>Name</label>
              <Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="John Doe" required />
            </div>
            <div className="form-group">
              <label>Email</label>
              <Input type="email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} placeholder="john@company.com" required />
            </div>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Department</label>
              <Input value={form.department} onChange={(e) => setForm({...form, department: e.target.value})} placeholder="Engineering" />
            </div>
            <div className="form-group">
              <label>Role</label>
              <Input value={form.role} onChange={(e) => setForm({...form, role: e.target.value})} placeholder="Developer" />
            </div>
          </div>
          <div className="modal-footer">
            <Button variant="secondary" type="button" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">{editing ? "Save" : "Add"}</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function APIKeys() {
  const [platforms, setPlatforms] = useState([]);
  const [selectedPlatform, setSelectedPlatform] = useState(null);
  const [keys, setKeys] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: "", key_prefix: "", description: "", scopes: "", rate_limit: "", expires_at: "" });

  useEffect(() => {
    fetch(`${API}/api/platforms`).then((r) => r.json()).then(setPlatforms);
  }, []);

  const fetchKeys = async () => {
    if (!selectedPlatform) return;
    const res = await fetch(`${API}/api/platforms/${selectedPlatform}/api-keys`);
    setKeys(await res.json());
  };

  useEffect(() => { fetchKeys(); }, [selectedPlatform]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    await fetch(`${API}/api/platforms/${selectedPlatform}/api-keys`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, scopes: form.scopes.split(",").map(s => s.trim()).filter(Boolean), rate_limit: form.rate_limit ? Number(form.rate_limit) : null })
    });
    setShowModal(false);
    setForm({ name: "", key_prefix: "", description: "", scopes: "", rate_limit: "", expires_at: "" });
    fetchKeys();
  };

  return (
    <section>
      <PageHeader title="API Keys" subtitle="Manage API key metadata (secrets not stored)" />
      <div className="grid">
        <article className="panel" style={{ maxWidth: 300 }}>
          <div className="panel-heading"><h2>Platforms</h2></div>
          <div className="platform-list">
            {platforms.map((p) => (
              <button
                key={p.id}
                className={`platform-item ${selectedPlatform === p.id ? "active" : ""}`}
                onClick={() => setSelectedPlatform(p.id)}
              >
                {p.account_name} <span className="platform-type">{p.platform}</span>
              </button>
            ))}
          </div>
        </article>
        <article className="panel" style={{ flex: 1 }}>
          <div className="panel-heading">
            <h2>API Keys {selectedPlatform && `for ${platforms.find(p => p.id === selectedPlatform)?.account_name}`}</h2>
            {selectedPlatform && <Button onClick={() => setShowModal(true)}>Add Key</Button>}
          </div>
          {keys.length ? (
            <div className="table-wrapper">
              <table className="table">
                <thead><tr><th>Name</th><th>Prefix</th><th>Scopes</th><th>Rate Limit</th><th>Expires</th><th>Status</th></tr></thead>
                <tbody>
                  {keys.map((key) => (
                    <tr key={key.id}>
                      <td>{key.name}</td>
                      <td><code>{key.key_prefix}••••</code></td>
                      <td>{key.scopes?.join(", ") || "-"}</td>
                      <td>{key.rate_limit || "-"}</td>
                      <td>{key.expires_at ? new Date(key.expires_at).toLocaleDateString() : "Never"}</td>
                      <td><StatusBadge status={key.is_active ? "active" : "offline"} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="empty">Select a platform to view API keys</p>
          )}
        </article>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Add API Key">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Name</label>
            <Input value={form.name} onChange={(e) => setForm({...form, name: e.target.value})} placeholder="Production Key" required />
          </div>
          <div className="form-group">
            <label>Key Prefix (first 12 chars)</label>
            <Input value={form.key_prefix} onChange={(e) => setForm({...form, key_prefix: e.target.value})} placeholder="sk-proj-abc123" required />
          </div>
          <div className="form-group">
            <label>Description</label>
            <Input value={form.description} onChange={(e) => setForm({...form, description: e.target.value})} placeholder="Used for production chatbot" />
          </div>
          <div className="form-group">
            <label>Scopes (comma-separated)</label>
            <Input value={form.scopes} onChange={(e) => setForm({...form, scopes: e.target.value})} placeholder="chat, embeddings, completions" />
          </div>
          <div className="form-row">
            <div className="form-group">
              <label>Rate Limit (req/min)</label>
              <Input type="number" value={form.rate_limit} onChange={(e) => setForm({...form, rate_limit: e.target.value})} placeholder="1000" />
            </div>
            <div className="form-group">
              <label>Expires At</label>
              <Input type="datetime-local" value={form.expires_at} onChange={(e) => setForm({...form, expires_at: e.target.value})} />
            </div>
          </div>
          <div className="modal-footer">
            <Button variant="secondary" type="button" onClick={() => setShowModal(false)}>Cancel</Button>
            <Button type="submit">Add</Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}

function Reports() {
  const [licenseReport, setLicenseReport] = useState(null);
  const [usageReport, setUsageReport] = useState(null);
  const [renewalReport, setRenewalReport] = useState(null);

  useEffect(() => {
    fetch(`${API}/api/reports/license-utilization`).then(r => r.json()).then(setLicenseReport);
    fetch(`${API}/api/reports/usage-summary`).then(r => r.json()).then(setUsageReport);
    fetch(`${API}/api/reports/upcoming-renewals`).then(r => r.json()).then(setRenewalReport);
  }, []);

  return (
    <section>
      <PageHeader title="Reports & Analytics" subtitle="License utilization, usage trends, and renewal tracking" />
      <div className="grid">
        <article className="panel">
          <div className="panel-heading"><h2>License Utilization</h2></div>
          {licenseReport?.report?.length ? (
            <div className="table-wrapper">
              <table className="table">
                <thead><tr><th>Product</th><th>Tier</th><th>Seats</th><th>Utilization</th><th>Status</th><th>Monthly Cost</th><th>Renewal</th></tr></thead>
                <tbody>
                  {licenseReport.report.map((item) => (
                    <tr key={item.subscription_id}>
                      <td>{item.product}</td>
                      <td>{item.tier}</td>
                      <td>{item.seats_active} / {item.seats_entitled}</td>
                      <td>{item.utilization_percent}%</td>
                      <td><StatusBadge status={item.status} /></td>
                      <td>${item.monthly_cost.toLocaleString()}</td>
                      <td>{item.renewal_date || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="empty">No subscriptions to report</p>}
        </article>
        <article className="panel">
          <div className="panel-heading"><h2>Upcoming Renewals</h2></div>
          {renewalReport?.report?.length ? (
            <div className="table-wrapper">
              <table className="table">
                <thead><tr><th>Product</th><th>Tier</th><th>Renewal Date</th><th>Days Left</th><th>Monthly Cost</th><th>Seats</th></tr></thead>
                <tbody>
                  {renewalReport.report.map((item) => (
                    <tr key={item.subscription_id}>
                      <td>{item.product}</td>
                      <td>{item.tier}</td>
                      <td>{item.renewal_date}</td>
                      <td>{item.days_until_renewal}</td>
                      <td>${item.monthly_cost.toLocaleString()}</td>
                      <td>{item.seats_entitled}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="empty">No upcoming renewals</p>}
        </article>
      </div>
    </section>
  );
}

function Settings() {
  return (
    <section>
      <PageHeader title="Settings" subtitle="Configure system preferences and integrations" />
      <div className="panel">
        <h3>General</h3>
        <div className="form-group">
          <label>Default Ollama URL</label>
          <Input placeholder="http://localhost:11434" disabled />
        </div>
        <h3>Notifications</h3>
        <p className="empty">Alert configuration coming soon</p>
        <h3>Integrations</h3>
        <p className="empty">Slack, Email, Webhooks coming soon</p>
      </div>
    </section>
  );
}

function App() {
  const [activeTab, setActiveTab] = useState("dashboard");

  const tabs = [
    { id: "dashboard", label: "Dashboard", icon: "📊" },
    { id: "ollama", label: "Ollama Servers", icon: "🖥️" },
    { id: "platforms", label: "Platforms", icon: "☁️" },
    { id: "subscriptions", label: "Subscriptions", icon: "📋" },
    { id: "users", label: "Users", icon: "👥" },
    { id: "api-keys", label: "API Keys", icon: "🔑" },
    { id: "reports", label: "Reports", icon: "📈" },
    { id: "settings", label: "Settings", icon: "⚙️" },
  ];

  const renderTab = () => {
    switch (activeTab) {
      case "dashboard": return <Dashboard />;
      case "ollama": return <OllamaServers />;
      case "platforms": return <Platforms />;
      case "subscriptions": return <Subscriptions />;
      case "users": return <Users />;
      case "api-keys": return <APIKeys />;
      case "reports": return <Reports />;
      case "settings": return <Settings />;
      default: return <Dashboard />;
    }
  };

  return (
    <div className="app">
      <nav className="sidebar">
        <div className="sidebar-header">
          <h1>LLM Governance</h1>
        </div>
        <ul className="nav-list">
          {tabs.map((tab) => (
            <li key={tab.id}>
              <button
                className={`nav-item ${activeTab === tab.id ? "active" : ""}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main className="main-content">
        {renderTab()}
      </main>
    </div>
  );
}

createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>
);
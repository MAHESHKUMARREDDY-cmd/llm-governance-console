import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import {
  Save,
  Bell,
  Globe,
  Shield,
  Database,
  Wrench,
} from "lucide-react";

const API = "";

export function Settings() {
  const [general, setGeneral] = useState({
    default_ollama_url: "http://localhost:11434",
    default_currency: "USD",
    timezone: "UTC",
    language: "en",
  });
  const [notifications, setNotifications] = useState({
    email_alerts: true,
    renewal_reminders: true,
    usage_alerts: false,
    weekly_reports: false,
  });
  const [integrations, setIntegrations] = useState({
    slack_webhook: "",
    teams_webhook: "",
    email_smtp: "",
  });
  const [security, setSecurity] = useState({
    session_timeout: 60,
    max_login_attempts: 5,
    require_mfa: false,
  });
  const [saving, setSaving] = useState<string | null>(null);

  const handleSave = async (section: string, data: any) => {
    setSaving(section);
    try {
      // In a real app, this would POST to the API
      await new Promise(resolve => setTimeout(resolve, 1000));
      console.log(`Saved ${section}:`, data);
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground mt-1">Configure system preferences and integrations</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Wrench className="h-5 w-5" />
            <CardTitle>General Settings</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="default_ollama_url">Default Ollama URL</Label>
              <Input
                id="default_ollama_url"
                value={general.default_ollama_url}
                onChange={e => setGeneral({...general, default_ollama_url: e.target.value})}
                placeholder="http://localhost:11434"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="default_currency">Default Currency</Label>
              <Input
                id="default_currency"
                value={general.default_currency}
                onChange={e => setGeneral({...general, default_currency: e.target.value})}
                placeholder="USD"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="timezone">Timezone</Label>
              <Input
                id="timezone"
                value={general.timezone}
                onChange={e => setGeneral({...general, timezone: e.target.value})}
                placeholder="UTC"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="language">Language</Label>
              <Input
                id="language"
                value={general.language}
                onChange={e => setGeneral({...general, language: e.target.value})}
                placeholder="en"
              />
            </div>
          </div>
          <Separator />
          <Button onClick={() => handleSave("general", general)} disabled={saving === "general"}>
            <Save className="mr-2 h-4 w-4" />
            {saving === "general" ? "Saving..." : "Save General Settings"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5" />
            <CardTitle>Notifications</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Email Alerts</p>
              <p className="text-sm text-muted-foreground">Receive email notifications for system alerts</p>
            </div>
            <Switch
              checked={notifications.email_alerts}
              onCheckedChange={checked => setNotifications({...notifications, email_alerts: checked})}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Renewal Reminders</p>
              <p className="text-sm text-muted-foreground">Get notified before subscription renewals</p>
            </div>
            <Switch
              checked={notifications.renewal_reminders}
              onCheckedChange={checked => setNotifications({...notifications, renewal_reminders: checked})}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Usage Alerts</p>
              <p className="text-sm text-muted-foreground">Alert when usage exceeds thresholds</p>
            </div>
            <Switch
              checked={notifications.usage_alerts}
              onCheckedChange={checked => setNotifications({...notifications, usage_alerts: checked})}
            />
          </div>
          <Separator />
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium">Weekly Reports</p>
              <p className="text-sm text-muted-foreground">Receive weekly summary reports via email</p>
            </div>
            <Switch
              checked={notifications.weekly_reports}
              onCheckedChange={checked => setNotifications({...notifications, weekly_reports: checked})}
            />
          </div>
          <Button onClick={() => handleSave("notifications", notifications)} disabled={saving === "notifications"}>
            <Save className="mr-2 h-4 w-4" />
            {saving === "notifications" ? "Saving..." : "Save Notification Settings"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Globe className="h-5 w-5" />
            <CardTitle>Integrations</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="slack_webhook">Slack Webhook URL</Label>
              <Input
                id="slack_webhook"
                value={integrations.slack_webhook}
                onChange={e => setIntegrations({...integrations, slack_webhook: e.target.value})}
                placeholder="https://hooks.slack.com/services/..."
              />
              <p className="text-sm text-muted-foreground">Incoming webhook URL for Slack notifications</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="teams_webhook">Microsoft Teams Webhook URL</Label>
              <Input
                id="teams_webhook"
                value={integrations.teams_webhook}
                onChange={e => setIntegrations({...integrations, teams_webhook: e.target.value})}
                placeholder="https://outlook.office.com/webhook/..."
              />
              <p className="text-sm text-muted-foreground">Incoming webhook URL for Teams notifications</p>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="email_smtp">Email SMTP Configuration</Label>
              <Input
                id="email_smtp"
                value={integrations.email_smtp}
                onChange={e => setIntegrations({...integrations, email_smtp: e.target.value})}
                placeholder="smtp://user:pass@host:587"
              />
              <p className="text-sm text-muted-foreground">SMTP connection string for email notifications</p>
            </div>
          </div>
          <Button onClick={() => handleSave("integrations", integrations)} disabled={saving === "integrations"}>
            <Save className="mr-2 h-4 w-4" />
            {saving === "integrations" ? "Saving..." : "Save Integration Settings"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            <CardTitle>Security</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="session_timeout">Session Timeout (minutes)</Label>
              <Input
                id="session_timeout"
                type="number"
                value={security.session_timeout}
                onChange={e => setSecurity({...security, session_timeout: Number(e.target.value)})}
                min="5"
                max="1440"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="max_login_attempts">Max Login Attempts</Label>
              <Input
                id="max_login_attempts"
                type="number"
                value={security.max_login_attempts}
                onChange={e => setSecurity({...security, max_login_attempts: Number(e.target.value)})}
                min="3"
                max="20"
              />
            </div>
            <div className="flex items-center gap-2 mt-6">
              <Switch
                id="require_mfa"
                checked={security.require_mfa}
                onCheckedChange={checked => setSecurity({...security, require_mfa: checked})}
              />
              <Label htmlFor="require_mfa" className="cursor-pointer">
                Require Multi-Factor Authentication
              </Label>
            </div>
          </div>
          <Button onClick={() => handleSave("security", security)} disabled={saving === "security"}>
            <Save className="mr-2 h-4 w-4" />
            {saving === "security" ? "Saving..." : "Save Security Settings"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            <CardTitle>Database</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-muted-foreground">Database management features coming soon.</p>
          <div className="flex gap-2">
            <Button variant="outline">Backup Database</Button>
            <Button variant="outline">Run Migrations</Button>
            <Button variant="destructive">Reset Database</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-destructive">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-destructive" />
            <CardTitle className="text-destructive">Danger Zone</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground mb-4">Irreversible actions that will delete data.</p>
          <Button variant="destructive" onClick={() => { if (confirm("This will delete ALL data. Are you sure?")) alert("Demo: Data reset not implemented") }}>
            Reset All Data
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
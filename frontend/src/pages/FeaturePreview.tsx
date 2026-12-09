import { ChangeEvent, useMemo, useState } from "react";
import { FileText, Lightbulb, Upload, WandSparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const DEFAULT_DOCUMENT = `# LLM Governance Console

## Hybrid LLM inventory
- Track private Ollama models and commercial LLM providers in one console.
- Show ownership, environment, data classification, and lifecycle status.

## Secure VM orchestration
- Manage Libvirt VM power operations and snapshots with validated identifiers.
- Keep local infrastructure actions air-gapped and auditable.

## Cost and access governance
- Track subscriptions, API-key metadata, seat usage, renewals, and spend.
- Enforce role-based access and protect secrets from frontend responses.

## Public Demo Mode
- Provide realistic simulated data without exposing the private backend.
- Keep the interface interactive for portfolio and stakeholder demonstrations.`;

type Feature = {
  title: string;
  requirements: string[];
};

function extractFeatures(document: string): Feature[] {
  const lines = document.split(/\r?\n/);
  const features: Feature[] = [];
  let current: Feature | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    const heading = line.match(/^#{1,3}\s+(.+)$/);
    const bullet = line.match(/^(?:[-*+]\s+|\d+[.)]\s+)(.+)$/);

    if (heading) {
      if (current) features.push(current);
      current = { title: heading[1].replace(/[*_`]/g, "").trim(), requirements: [] };
    } else if (bullet && current) {
      current.requirements.push(bullet[1].replace(/[*_`]/g, "").trim());
    }
  }

  if (current) features.push(current);

  if (features.length === 0 && document.trim()) {
    return document
      .split(/\n\s*\n/)
      .map((paragraph, index) => ({
        title: `Feature ${index + 1}`,
        requirements: [paragraph.replace(/[#*_`]/g, "").replace(/\s+/g, " ").trim()],
      }))
      .filter((feature) => feature.requirements[0]);
  }

  return features;
}

export function FeaturePreview() {
  const [document, setDocument] = useState(DEFAULT_DOCUMENT);
  const [fileName, setFileName] = useState("project-brief.md");
  const features = useMemo(() => extractFeatures(document), [document]);

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setDocument(String(reader.result ?? ""));
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3">
          <FileText className="h-7 w-7 text-sky-700" />
          <h1 className="text-3xl font-bold tracking-tight">Document to Features</h1>
        </div>
        <p className="mt-1 text-muted-foreground">
          Preview project text locally and turn headings and requirements into feature cards.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <CardTitle>Document preview</CardTitle>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
                <Upload className="h-4 w-4" />
                Upload .md or .txt
                <input className="sr-only" type="file" accept=".md,.txt,text/plain,text/markdown" onChange={handleFile} />
              </label>
            </div>
            <p className="text-xs text-muted-foreground">Currently previewing: {fileName}. Content stays in this browser.</p>
          </CardHeader>
          <CardContent>
            <textarea
              value={document}
              onChange={(event) => {
                setFileName("pasted-text.md");
                setDocument(event.target.value);
              }}
              className="min-h-[440px] font-mono text-sm"
              aria-label="Document text"
              placeholder="Paste a project brief, requirements document, or Markdown plan..."
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <WandSparkles className="h-5 w-5 text-amber-600" />
              <CardTitle>Extracted feature cards</CardTitle>
            </div>
            <p className="text-xs text-muted-foreground">
              {features.length} feature{features.length === 1 ? "" : "s"} detected from headings and bullet points.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            {features.length === 0 ? (
              <div className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
                Add a heading and requirements to generate a feature card.
              </div>
            ) : (
              features.map((feature, index) => (
                <div key={`${feature.title}-${index}`} className="rounded-lg border bg-card p-4 shadow-sm">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="h-4 w-4 text-amber-500" />
                      <h3 className="font-semibold">{feature.title}</h3>
                    </div>
                    <Badge variant="secondary">Feature {index + 1}</Badge>
                  </div>
                  {feature.requirements.length > 0 ? (
                    <ul className="list-disc space-y-1 pl-6 text-sm text-muted-foreground">
                      {feature.requirements.map((requirement) => <li key={requirement}>{requirement}</li>)}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">Add bullet requirements under this heading.</p>
                  )}
                </div>
              ))
            )}
            <Button variant="outline" onClick={() => setDocument(DEFAULT_DOCUMENT)}>
              Restore project brief example
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

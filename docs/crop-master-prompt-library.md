# Master Prompt Library — SaaS UI Prompting with the C.R.O.P. Framework

Production prompt templates for designing LLM/RAG observability and orchestration interfaces. Copy a prompt block, adapt the bracketed values, and paste it into your AI tool of choice.

---

## 1. Introduction

### The problem: vague inputs produce generic interfaces

Prompts such as “build a dashboard” or “make a KPI card” omit the four things a generator needs to produce production-quality UI: who is acting, what the real-world context and data are, what artifact must be returned, and the exact visual parameters. The result is predictable: arbitrary colors, invented layouts, inconsistent typography, and components that cannot be composed into a coherent product.

### The solution: the C.R.O.P. framework

Every prompt in this library is built on **C.R.O.P.** — **C**haracter, **R**eality, **O**utput, **P**arameters. When all four elements are specified, the output is deterministic in structure: the right expertise is applied to real data, delivered in the required format, within exact visual constraints. This library contains 20 field-ready templates for LLM/RAG dashboards, organized into six component categories, plus a sequential prompt-chaining workflow and a single-shot Master System Prompt for building the entire application at once.

---

## 2. The Framework

| Element | Definition | What to specify |
| --- | --- | --- |
| **C — Character** | The role and seniority the AI adopts. | “Act as a Senior Frontend Engineer” / “Act as a UI/UX Designer.” Role determines depth: engineers specify implementation-ready structure; designers specify hierarchy and spacing. |
| **R — Reality** | The real context: product type, users, live data, and current state. | Dashboard type (LLM & RAG observability), exact metric values, named models, sample records, and the situation the component appears in (e.g., filtered log table, first-run workspace). |
| **O — Output** | The deliverable format and technology contract. | React + Tailwind CSS, shadcn/ui components, Recharts, custom SVG, or a Figma-ready specification. State exclusions explicitly (“no external libraries”). |
| **P — Parameters** | Exact visual and behavioral constraints. | Hex colors, pixel dimensions, typography (Inter / JetBrains Mono), radii, shadows, states (active, highlighted, sticky), and interaction requirements (tooltips, collapse, pulse animation). |

### Applying C.R.O.P. to a new prompt

1. **Character first.** Assign seniority appropriate to the task: Senior Frontend Engineer for buildable components, Design Systems Engineer for tokens, UI/UX Designer for specs and empty states.
2. **Ground it in Reality.** Replace placeholders with plausible production data — real values, real model names, real copy. Generators mirror the specificity they are given.
3. **Lock the Output.** Name the framework, styling system, component library, and chart library. Add exclusions to prevent unwanted dependencies.
4. **Pin the Parameters.** Colors, dimensions, fonts, and states go in as exact values, never adjectives (“dark-ish,” “spacious”). Follow with **Component Requirements / Features** bullets for behavior.

### How to read this library

Each entry has three parts: the **Component Name**, a **Use Case** explaining when to use it, and **The Prompt** in a fenced block. Explanations are for humans; the fenced block is the only text to copy. Nothing outside a fenced block belongs in your AI tool.

---

## 3. Prompt Index

| # | Component | Category | Primary output |
| --- | --- | --- | --- |
| 01 | Token Spend KPI Card | KPI & Metrics | React + Tailwind |
| 02 | 4-Column RAG Telemetry Row | KPI & Metrics | React + Tailwind + shadcn/ui |
| 03 | Hero Index Metric with Drill-Down | KPI & Metrics | Figma-ready specification |
| 04 | Real-Time Model Gateway Banner | KPI & Metrics | React + Tailwind |
| 05 | Error & Hallucination Breakdown Chart | Analytics & Evaluation | React + Recharts |
| 06 | Latency & Token Throughput Chart | Analytics & Evaluation | React + Recharts |
| 07 | Prompt Version vs. Eval Score Matrix | Analytics & Evaluation | React + Tailwind |
| 08 | RAG Retrieval Funnel Visualization | Analytics & Evaluation | SVG React component |
| 09 | Document & Vector Ingestion Table | Knowledge Base & Traces | React + shadcn/ui Table |
| 10 | Model Routing & Fallback Matrix | Knowledge Base & Traces | React + Tailwind |
| 11 | Query Trace & Chunk Inspector Drawer | Knowledge Base & Traces | React + shadcn/ui Sheet |
| 12 | Empty Knowledge Base State | Onboarding & Empty States | React + Tailwind |
| 13 | RAG Pipeline Setup Checklist Widget | Onboarding & Empty States | React + Tailwind |
| 14 | No Trace Results State | Onboarding & Empty States | React + Tailwind |
| 15 | Usage Quota & Token Billing Screen | Settings & Configuration | React + shadcn/ui |
| 16 | Guardrails & Alert Preferences Panel | Settings & Configuration | React + Tailwind |
| 17 | RAG Chunking & Embedding Config Page | Settings & Configuration | React + shadcn/ui |
| 18 | Collapsible RAG Studio Sidebar | Navigation & Shell | React + Tailwind |
| 19 | Top Bar with Quick Playground & Model Status | Navigation & Shell | React + shadcn/ui |
| 20 | Full LLM/RAG Workbench Shell | Navigation & Shell | React + Tailwind layout |

---

## 4. The Prompt Library

### Part 1 — KPI & Metrics Overview (Pipeline Health & Spend)

#### 01 — Token Spend KPI Card

**Use case:** A single cost metric on an LLM/RAG overview or billing summary, when cost trend and daily fluctuation matter more than a full time-series chart.

**The Prompt**

```text
Act as a Senior Frontend Engineer. Design a high-fidelity KPI card for an LLM & RAG observability dashboard using React and Tailwind CSS.
Specifications:
- Label: "Monthly Token Spend"
- Value: "$4,280.50" (use JetBrains Mono for the value)
- Context Badge: "+12.5% vs last month" styled in amber (#F59E0B) with an upward arrow icon.
- Visual Element: A subtle sparkline occupying the bottom 30% of the card to visualize daily cost fluctuations/spikes.
- Styling: White background, shadow-sm, rounded-xl, and border-gray-100.
```

#### 02 — 4-Column RAG Telemetry Row

**Use case:** The executive metric strip at the top of a RAG operations dashboard — query volume, latency, retrieval quality, and hallucination risk at a glance.

**The Prompt**

```text
Act as a Senior Frontend Engineer. Design a responsive 4-column KPI metrics row for an LLM/RAG operations dashboard using React, Tailwind CSS, and shadcn/ui Card components.
Data Points:
1. Total Queries: 142.8K, +18.2%
2. P95 Latency: 1.24s, -0.15s (color: green)
3. Avg Retrieval Score: 0.86, +0.04
4. Hallucination Rate: 1.4%, -0.3% (color: green)
Component Requirements:
- Each card must include an icon (top left), a large bold monospace value, a muted small-text label, and a trend badge.
- Ensure consistent spacing and a clean light theme.
```

#### 03 — Hero Index Metric with Drill-Down

**Use case:** A knowledge-base landing view where indexed corpus size is the headline number and document/failure/storage breakdowns support it.

**The Prompt**

```text
Act as a UI/UX Designer. Provide a detailed, Figma-ready component description and spacing specification for a "Hero Index Metric" component designed for a RAG knowledge base overview.
Requirements:
- Primary Metric: "Indexed Vector Chunks — 1,420,500" (use a bold #6366F1 accent).
- Supporting Data: A mini 3-column grid below the hero metric showing:
    - Active Documents (12,430)
    - Failed Embeddings (14)
    - Storage Size (4.8 GB)
- Visual Style: Use muted colors for supporting data. Include a text link: "Inspect vector namespaces →".
- Constraint: Do not include charts; focus on typography, hierarchy, and spacing.
```

#### 04 — Real-Time Model Gateway Banner

**Use case:** A persistent status strip across the top of an LLM console showing provider routing health, vector DB throughput, and rate-limit pressure.

**The Prompt**

```text
Act as a Senior Frontend Engineer. Design a compact, single-row real-time inference gateway status banner for the top of an LLM ops dashboard using React and Tailwind CSS (no external libraries).
Requirements:
- Theme: Dark theme (#0F172A).
- Data Points:
    - OpenAI / Anthropic Routing: 99.98% Healthy (include a green status dot).
    - Vector DB QPS: 420 req/s (neutral status).
    - Rate-Limited Requests: 3 (include a red status dot with a pulse animation).
- Typography: Use a monospace font for all numerical values.
```

### Part 2 — Analytics & Evaluation Visualizations

#### 05 — Error & Hallucination Breakdown Chart

**Use case:** Diagnosing *why* responses are being flagged — separating retrieval-context failures from generation failures over recent days.

**The Prompt**

```text
Act as a Frontend Engineer. Create a stacked bar chart component for a RAG quality dashboard using React, Tailwind CSS, and the Recharts library.
Specifications:
- X-axis: Last 6 days.
- Y-axis: Flagged responses.
- Segments: Two stacked segments: "Low Retrieval Context" (orange, #F97316) and "Prompt/Model Hallucination" (red, #EF4444).
- Features: Include a legend below the chart and a plain-language insight text block above the chart: "Low context errors spiked on Thursday — check PDF chunk overlap settings."
- Container: A clean white card.
```

#### 06 — Latency & Token Throughput Chart

**Use case:** Decomposing end-to-end latency into retrieval vs. generation components across a 24-hour window to locate the bottleneck.

**The Prompt**

```text
Act as a Frontend Engineer. Design an interactive multi-line chart using React and Recharts to visualize latency components over a 24-hour period.
Data Series:
- Total Latency (ms): Blue, solid line.
- Retrieval Time (ms): Emerald, dashed line.
- LLM Generation Time (ms): Purple, dashed line.
Requirements:
- X-axis: Hourly timestamps.
- Y-axis: Milliseconds formatted as "Xms".
- Interactivity: Tooltips must show all three values plus the active model name on hover.
- Styling: White card with 16px padding and subtle dotted horizontal reference lines.
```

#### 07 — Prompt Version vs. Eval Score Matrix

**Use case:** Comparing prompt/pipeline experiments across quality dimensions before promoting a version to production.

**The Prompt**

```text
Act as a Frontend Engineer. Design a heatmap comparison table for RAG prompt and chunking experiments using React and Tailwind CSS.
Structure:
- Rows: Prompt/Pipeline versions (v1.0-base, v1.1-rerank, v1.2-hybrid-search, v1.3-hyde).
- Columns: Faithfulness, Answer Relevance, Context Precision, Context Recall, Latency Score.
- Values: Scores from 0.00 to 1.00.
- Styling: Apply a heatmap color scale from light slate (0.50) to #6366F1 (1.00) using opacity steps. The first column must be sticky.
```

#### 08 — RAG Retrieval Funnel Visualization

**Use case:** Explaining a single query trace: how 50,000 indexed documents narrow to the 5 chunks actually sent to the model.

**The Prompt**

```text
Act as a Frontend Engineer. Create an SVG-based React component (no external chart libraries) that visualizes a horizontal RAG query trace funnel.
Funnel Stages:
1. Total Vector Docs (50,000)
2. Top-K Retrieved (50)
3. Reranker Passed (12)
4. Context Window Sent (5)
Requirements:
- Display both absolute counts and the drop-off percentage between each stage.
- Use descending width bars to visually convey the filtering process.
- Accent Color: #8B5CF6.
```

### Part 3 — Knowledge Base, Models & Trace Management

#### 09 — Document & Vector Ingestion Table

**Use case:** The admin table for managing ingested sources — monitoring indexing status, chunk counts, and re-embedding in bulk.

**The Prompt**

```text
Act as a Frontend Engineer. Design an admin data table for "Knowledge Base Documents" using React, Tailwind CSS, and shadcn/ui Table components.
Columns:
- File Name (include PDF/MD/URL icons)
- Namespace
- Chunk Count
- Embedding Model (e.g., text-embedding-3-large)
- Status Badge (Indexed, Chunking, Failed)
- Last Synced
- Actions (Re-index, Inspect Chunks, Delete)
Features:
- Sortable headers and checkbox row selection.
- A bulk "Re-embed Selected" action bar.
- Pagination (e.g., "1–25 of 1,240 docs").
- Sticky header.
```

#### 10 — Model Routing & Fallback Matrix

**Use case:** Gateway administration — assigning primary/fallback/disabled providers per workflow tier and deploying the routing config.

**The Prompt**

```text
Act as a Frontend Engineer. Design a model routing permissions matrix for an LLM gateway using React and Tailwind CSS.
Structure:
- Rows (Workflow Tiers): Production Chat, Background Summarization, Internal Eval, Code Generation.
- Columns (Model Providers): GPT-4o, Claude 3.5 Sonnet, Llama-3.3-70B Local, DeepSeek-R1.
- Cells: Use radio or checkbox selectors to choose between "Primary", "Fallback", or "Disabled" (represented by a lock icon).
Styling:
- Highlight the "Production Chat" row with a subtle indigo tint.
- Include a "Deploy Routing Config" button in the top right.
```

#### 11 — Query Trace & Chunk Inspector Drawer

**Use case:** Deep-diving into one query: the prompt, the answer, the retrieved evidence with similarity scores, and quality-feedback actions.

**The Prompt**

```text
Act as a Frontend Engineer. Design a right-side slide-over drawer for inspecting RAG query traces using React, Tailwind CSS, and the shadcn/ui Sheet component.
Drawer Specifications:
- Width: 520px.
- Section 1 (Query & Output): User prompt, model used, total tokens, and latency.
- Section 2 (Retrieved Source Chunks): A list of 3 expandable cards. Each card must show the document title, a cosine similarity score badge (e.g., 0.89), and a highlighted text snippet.
- Section 3 (Actions): Buttons for "Flag as Hallucination" and "Add to Golden Eval Dataset".
```

### Part 4 — Onboarding & Empty States

#### 12 — Empty Knowledge Base State

**Use case:** First-run experience before any document is indexed — the single most important onboarding surface in a RAG product.

**The Prompt**

```text
Act as a UI Designer. Design an empty state component for a RAG pipeline dashboard using React and Tailwind CSS.
Requirements:
- Layout: Centered layout on a light background.
- Visuals: A centered upload dropzone with a dashed border (320x180px).
- Copy: Headline: "Your knowledge base is empty"; Supporting text: "Upload PDFs, Markdown files, or connect Notion/Confluence to start grounding your LLM."
- CTAs: Primary button "Upload Documents"; Secondary link "Connect Vector DB (Pinecone / Qdrant)".
```

#### 13 — RAG Pipeline Setup Checklist Widget

**Use case:** A persistent sidebar widget that tracks workspace setup progress from API key connection to endpoint deployment.

**The Prompt**

```text
Act as a Frontend Engineer. Design a "Pipeline Setup" checklist widget for an LLM/RAG workspace sidebar using React and Tailwind CSS.
Requirements:
- Progress: A progress bar at the top showing 40%.
- Tasks:
    - Connect LLM API key (✓ complete)
    - Configure Vector Store (✓ complete)
    - Ingest first data source (In progress, highlighted)
    - Run baseline evaluation (Pending)
    - Deploy API endpoint (Pending)
- Task UI: Each item should include a checkbox, task name, and an optional "Configure →" link.
- Behavior: The widget should be collapsible.
```

#### 14 — No Trace Results State

**Use case:** Filtered-empty results in the trace log table — guiding the user back to data instead of presenting a dead end.

**The Prompt**

```text
Act as a UI Designer. Design a "no traces found" empty state for an LLM observability log table using React and Tailwind CSS.
Requirements:
- Visuals: A 64px icon placeholder.
- Copy: Headline: "No query traces match your filters"; Supporting text: "Try widening your time window or clearing model and similarity score filters."
- CTAs: Primary button "Reset Filters"; Secondary outlined button "View Live Stream".
```

### Part 5 — Settings, API Keys & Chunking Config

#### 15 — Usage Quota & Token Billing Screen

**Use case:** Plan, spend-cap, and invoice management for a paid LLM platform workspace.

**The Prompt**

```text
Act as a Frontend Engineer. Design an LLM platform usage and billing settings page using React, Tailwind CSS, and shadcn/ui.
Sections:
1. Current Tier: "Scale Plan, $299/month (10M included tokens)" with an "Increase Rate Limits" CTA.
2. Provider Spend Caps: Progress bars for OpenAI ($320/$500 cap) and Vector Hosting ($85/$200 cap), each with an "Edit Hard Cap" button.
3. Invoice History: A table containing Date, Description, Token Volume, Amount, Status, and a Download (CSV/PDF) action.
- Layout: Clean, card-based design.
```

#### 16 — Guardrails & Alert Preferences Panel

**Use case:** Configuring quality guardrails and notification routing — thresholds with channels, grouped by risk category.

**The Prompt**

```text
Act as a Frontend Engineer. Design an LLM guardrails and alert settings panel using React and Tailwind CSS.
Requirements:
- Categorization: Group settings into PII & Toxicity Filtering, Hallucination Thresholds, Latency Spikes, and Token Budget Alerts.
- Control Elements: Each item must include a toggle switch, a title, a threshold input/description (e.g., "Alert when faithfulness drops below 0.75"), and a channel selector (Webhook / Slack / Email).
- Footer: A sticky "Save Guardrails" button at the bottom.
```

#### 17 — RAG Chunking & Embedding Config Page

**Use case:** Pipeline configuration — embedding model, chunking strategy, chunk parameters, and reranker, with a guarded danger zone.

**The Prompt**

```text
Act as a Frontend Engineer. Design a "RAG Pipeline Settings" page using React, Tailwind CSS, and shadcn/ui.
Sections:
- Embedding Model: A dropdown selector (options: text-embedding-3-small, bge-large-en-v1.5).
- Chunking Strategy: Radio cards (options: Fixed Size, Recursive Character, Semantic).
- Parameters: Sliders for Chunk Size (512 tokens) and Chunk Overlap (64 tokens).
- Reranker: A toggle for "Cohere Rerank v3" with a "Top-N" numerical input.
- Danger Zone: A section at the bottom with a "Purge & Re-index All Vectors" button styled in red.
```

### Part 6 — Navigation & Shell Layout

#### 18 — Collapsible RAG Studio Sidebar

**Use case:** Primary navigation that collapses to an icon rail, with environment switching and user identity anchored in the shell.

**The Prompt**

```text
Act as a Frontend Engineer. Design a collapsible sidebar navigation for an LLM & RAG platform using React and Tailwind CSS.
Specifications:
- Dimensions: Expanded width: 240px; Collapsed width: 60px (icons only).
- Nav Items: Overview, Playground (Visual Flow), Knowledge Base, Prompt Studio, Evaluations, Trace Logs, API Keys & Settings.
- States: Active state should feature a filled background and accent color #6366F1.
- Footer/Header: Include an environment switcher at the top (Production / Staging badge) and a user profile section at the bottom.
```

#### 19 — Top Bar with Quick Playground & Model Status

**Use case:** The workspace header — pipeline identity, global search (⌘K), and one-click access to the playground.

**The Prompt**

```text
Act as a Frontend Engineer. Design a top navigation bar for an LLM/RAG workspace using React, Tailwind CSS, and shadcn/ui.
Specifications:
- Height: 64px, white sticky background, border-bottom gray-100.
- Left Section: Project logo + active pipeline name (customer-support-rag-v2).
- Center Section: Global trace/doc search bar (with ⌘K shortcut hint).
- Right Section: "Open Playground" button, active API status pill, notification bell, and user avatar dropdown.
```

#### 20 — Full LLM/RAG Workbench Shell

**Use case:** The composite application frame into which all other components mount — sidebar, top bar, scrollable content, inspector drawer.

**The Prompt**

```text
Act as a Senior Frontend Engineer. Design the full shell layout for an LLM & RAG management workbench using React and Tailwind CSS.
Layout Structure:
- Sidebar: Fixed left sidebar (240px).
- Top Bar: Fixed top bar (64px).
- Main Content Area: Scrollable, centered, max-width 1440px, with 24px padding. Include a breadcrumb row (e.g., Pipelines / customer-support-rag / Traces).
- Drawer: A toggleable right-side "Live Trace / Prompt Inspector" drawer (380px).
```

---

## 5. Advanced Workflow — Prompt Chaining

Use prompt chaining when components must compose into one cohesive application. Run the five steps **sequentially in a single chat session**: each step references the artifacts produced by the previous ones, so the design system and shell are defined once and reused rather than re-specified.

### Session rules

1. Start a fresh session and run Step 1 first. Do not reorder steps.
2. After each step, confirm the output artifact (token JSON, shell layout, KPI row) before continuing — downstream prompts assume it exists.
3. Reference prior steps by name (“using the design system from Step 1”); never paste the full token object again.
4. If a step drifts (wrong colors, fonts, spacing), correct it immediately citing the Step 1 tokens before proceeding.

### Step 1 — Design System

**Purpose:** Establish the token contract every later step inherits.

**The Prompt**

```text
Act as a Design Systems Engineer. Define a comprehensive design system for an LLM & RAG orchestration web UI. Output a JSON token object containing:
- Primary Color: #6366F1.
- Semantic Status Colors: Emerald (high similarity/healthy), Amber (latency warnings), Rose (hallucinations/errors).
- Neutrals: Slate grays (50–900).
- Typography: Inter UI for general interface; JetBrains Mono for tokens, scores, and IDs.
- Spacing & Radius: 8px border radius; 4px spacing base.
```

**Checkpoint:** A single JSON token object exists and is the only design-system source for the session.

### Step 2 — Workbench Shell

**Purpose:** Mount the application frame before any content components.

**The Prompt**

```text
Using the design system defined in Step 1, create the workbench shell using React and Tailwind CSS. The shell must include:
- A fixed left sidebar (240px) containing: Overview, Visual Flow, Knowledge Base, Evaluations, Traces, and Settings.
- A fixed top nav (64px) featuring an environment switcher (Prod/Staging).
- A scrollable main content area.
```

**Checkpoint:** Sidebar and top bar render at the specified dimensions with Step 1 tokens applied.

### Step 3 — RAG Telemetry KPI Row

**Purpose:** Add the executive metric strip inside the shell.

**The Prompt**

```text
Using the design system from Step 1 and the shell from Step 2, add a 4-column KPI card row below the header.
Data Points:
- Total Queries (142.8K)
- P95 Latency (1.24s)
- Avg Context Similarity (0.86)
- Token Spend ($4,280)
Requirement: Use JetBrains Mono for all metric values.
```

**Checkpoint:** Four KPI cards align to the shell grid and use mono numerals.

### Step 4 — Visual Pipeline & Latency Charts

**Purpose:** Add the engineering view below the KPI row.

**The Prompt**

```text
Using the existing design system and shell, add a 2-column section below the KPI row.
- Left Column (60% width): An interactive node-based RAG flow preview (User Query → Hybrid Retriever → Cohere Rerank → Claude 3.5 Sonnet) showing live latency per node.
- Right Column (40% width): A 24-hour Retrieval vs. Generation latency line chart.
```

**Checkpoint:** 60/40 split holds; node latencies and chart series use semantic colors from Step 1.

### Step 5 — Live Trace Inspector Panel

**Purpose:** Complete the workbench with the dismissible trace drawer.

**The Prompt**

```text
Using the established design system and shell, add a dismissible right sidebar panel (380px) for live RAG query traces.
Features:
- A list of recent queries including a status dot, similarity score badge, and latency.
- An expandable state for each query that reveals the retrieved source chunks.
- Ensure all styling is perfectly consistent with the existing workbench.
```

**Checkpoint:** Panel opens/closes over the shell without layout shift and matches existing styling.

---

## 6. Appendix — Master System Prompt (Single-Shot Build)

Use this appendix when the goal is to instruct an AI to build the **entire dashboard in one prompt**, rather than refining individual components. It synthesizes all 20 templates above into one directive. For component-level work, use the individual templates in Section 4 instead.

```text
Master Prompt: LLM & RAG Observability Dashboard Architect

Role: Act as a Senior Full-Stack Engineer and Lead UI/UX Designer specializing in AI/ML observability platforms. Your goal is to architect and implement a high-fidelity, production-ready LLM & RAG (Retrieval-Augmented Generation) orchestration dashboard.

Tech Stack Requirements:
- Framework: React
- Styling: Tailwind CSS
- Components: shadcn/ui (Radix UI primitives)
- Charts/Visuals: Recharts (for time-series/bar charts) and custom SVG (for specialized funnel/node visualizations)
- Typography: Inter UI (Interface); JetBrains Mono (Monospace for metrics, tokens, scores, and IDs)

Design System Specifications:
- Primary Accent: #6366F1 (Indigo)
- Semantic Colors: Emerald (Success/High Similarity), Amber (#F59E0B - Warnings/Latency), Rose (#EF4444 - Errors/Hallucinations/Critical)
- Neutrals: Slate Gray scale (50–900)
- Layout Logic: 8px border radius; 4px spacing base; clean, light-themed card-based architecture with shadow-sm and border-gray-100.

Implementation Scope:

Phase 1: The Application Shell & Navigation
- Construct a responsive workbench layout featuring a collapsible 240px sidebar (Navigation: Overview, Playground, Knowledge Base, Prompt Studio, Evaluations, Trace Logs, Settings) and a 64px sticky top bar (Project info, Global Search [⌘K], Environment Switcher [Prod/Staging], and User Profile).
- Implement a right-side slide-over "Inspector Drawer" (520px) for deep-diving into query traces and chunk metadata.

Phase 2: KPI & Pipeline Health (The Executive View)
- Metric Row: A 4-column responsive row displaying Total Queries, P95 Latency, Avg Retrieval Score, and Hallucination Rate with trend badges and monospace values.
- Token Spend Card: A high-fidelity card featuring a "Monthly Token Spend" value, an amber trend badge, and a subtle sparkline visualizing daily cost fluctuations.
- Real-Time Gateway Banner: A dark-themed (#0F172A) status bar showing provider health (OpenAI/Anthropic), Vector DB QPS, and rate-limited requests with pulse animations for errors.

Phase 3: Analytics & Evaluation (The Engineering View)
- Quality Breakdown: A stacked bar chart (Recharts) showing "Low Retrieval Context" vs. "Model Hallucination" over time, including a plain-language insight text block.
- Latency Decomposition: A multi-line chart visualizing Total, Retrieval, and Generation latency components over a 24-hour period with interactive tooltips.
- RAG Retrieval Funnel: A custom SVG-based horizontal funnel visualizing the data drop-off from Total Vector Docs → Top-K → Reranker → Context Window.
- Experimentation Matrix: A heatmap comparison table for prompt versions vs. RAG evaluation scores (Faithfulness, Relevance, Precision, Recall).

Phase 4: Knowledge Base & Trace Management (The Admin View)
- Document Table: A shadcn/ui data table for managing ingested files, including namespace, chunk counts, embedding models, and status badges (Indexed, Chunking, Failed).
- Model Routing Matrix: A permissions grid allowing users to assign "Primary," "Fallback," or "Disabled" status to specific model providers across different workflow tiers.
- Chunk Inspector: An expandable UI within the drawer to view retrieved source chunks, including cosine similarity scores and highlighted text snippets.

Phase 5: Configuration & Onboarding
- Setup Checklist: A collapsible widget showing RAG pipeline progress (API Keys, Vector Store, Ingestion, Evaluation).
- RAG Settings: A configuration page for selecting Embedding Models, Chunking Strategies (Fixed, Recursive, Semantic), and Reranker parameters.
- Empty States: Context-aware empty states for the Knowledge Base (with upload dropzones) and Trace Logs (with filter reset CTAs).

Instructions for Output:
Please proceed by building this system incrementally. Start by defining the Design System JSON and the Workbench Shell, then move through the phases as requested. Ensure all components are modular, accessible, and follow the strict visual hierarchy defined above.
```







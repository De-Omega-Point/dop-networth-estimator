import React, { useEffect, useMemo, useRef, useState } from "react";

/**
 * De‑Omega‑Point Project Net Worth Estimator (Plain React + Tailwind)
 * - GitHub + Vercel friendly
 * - Auto-saves to localStorage
 * - Export/Import JSON snapshots
 * - Pitch Mode (one-page investor view)
 * - PDF export via Print-to-PDF (with print stylesheet)
 *
 * Note: heuristic planning tool, not financial advice.
 */

const STORAGE_KEY = "dop_networth_portfolio_v1";

const AUD = (n) => {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return "–";
  return new Intl.NumberFormat("en-AU", {
    style: "currency",
    currency: "AUD",
    maximumFractionDigits: 0,
  }).format(Number(n));
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

const DEFAULT_PROJECT = () => ({
  id: crypto.randomUUID(),
  name: "",
  description: "",
  stage: "Idea",
  market: "B2B",
  marketSize: "Large ($1B–$10B)",
  customer: "",
  revenueModel: ["Subscription"],
  pricing: "",
  arr: "",
  oneOffRevenue: "",
  users: "",
  emailList: "",
  partnerships: "",
  ipAssets: "",
  moat: { technical: 2, data: 1, brand: 2, regulatory: 1, networkEffects: 1 },
  replicationTime: "6–12 months",
  capitalNeeded: "$1K–$10K",
  platformDependency: 2,
  executionRisk: 3,
  regulatoryRisk: 2,
  notes: "",
});

const STAGES = ["Idea", "Prototype", "Pilot", "Revenue", "Scaling"];
const MARKET_SIZES = [
  "Niche (< $100M)",
  "Mid-market ($100M–$1B)",
  "Large ($1B–$10B)",
  "Massive ($10B+)",
];
const REVENUE_MODELS = [
  "Subscription",
  "Usage-based",
  "Licensing",
  "SaaS",
  "Consulting/Services",
  "Marketplace",
  "Hardware+Software",
  "IP/Royalties",
  "Data Monetisation",
];
const REPLICATION = ["< 3 months", "6–12 months", "1–2 years", "3+ years"];
const CAPITAL = ["$0–$1K", "$1K–$10K", "$10K–$100K", "$100K+"];

function scoreStage(stage) {
  switch (stage) {
    case "Idea":
      return 1.0;
    case "Prototype":
      return 1.15;
    case "Pilot":
      return 1.35;
    case "Revenue":
      return 1.6;
    case "Scaling":
      return 1.9;
    default:
      return 1.0;
  }
}

function scoreMarketSize(ms) {
  if (ms.startsWith("Niche")) return 0.85;
  if (ms.startsWith("Mid-market")) return 1.0;
  if (ms.startsWith("Large")) return 1.12;
  return 1.25;
}

function scoreReplication(rep) {
  if (rep === "< 3 months") return 0.9;
  if (rep === "6–12 months") return 1.0;
  if (rep === "1–2 years") return 1.1;
  return 1.2;
}

function scoreCapital(cap) {
  if (cap === "$0–$1K") return 1.05;
  if (cap === "$1K–$10K") return 1.0;
  if (cap === "$10K–$100K") return 0.92;
  return 0.85;
}

function moatComposite(moat) {
  const w = { technical: 0.28, data: 0.2, brand: 0.2, regulatory: 0.17, networkEffects: 0.15 };
  const avg =
    moat.technical * w.technical +
    moat.data * w.data +
    moat.brand * w.brand +
    moat.regulatory * w.regulatory +
    moat.networkEffects * w.networkEffects;
  return 0.9 + ((avg - 1) / 4) * 0.35;
}

function riskPenalty({ platformDependency, executionRisk, regulatoryRisk }) {
  const avg = (platformDependency + executionRisk + regulatoryRisk) / 3;
  return 1.0 - ((avg - 1) / 4) * 0.28;
}

function baseValuation(project) {
  const arr = Number(project.arr || 0);
  const oneOff = Number(project.oneOffRevenue || 0);

  const stageM = scoreStage(project.stage);
  const mktM = scoreMarketSize(project.marketSize);
  const moatM = moatComposite(project.moat);
  const repM = scoreReplication(project.replicationTime);
  const capM = scoreCapital(project.capitalNeeded);
  const riskM = riskPenalty(project);

  const quality = stageM * mktM * moatM * repM * capM * riskM;

  const modelBoost = project.revenueModel.includes("Consulting/Services") ? 0.7 : 1.0;
  const baseMultiple =
    project.stage === "Scaling" ? 5.5 :
    project.stage === "Revenue" ? 4.0 :
    project.stage === "Pilot" ? 2.5 : 1.5;

  const revenueDriven = (arr * baseMultiple + oneOff * 1.1) * modelBoost * (0.85 + (quality - 0.8));

  const anchor =
    project.stage === "Idea" ? 75000 :
    project.stage === "Prototype" ? 180000 :
    project.stage === "Pilot" ? 450000 :
    project.stage === "Revenue" ? 900000 : 1500000;

  const users = Number(project.users || 0);
  const list = Number(project.emailList || 0);
  const tractionBoost = 1 + clamp((users / 2000) * 0.15 + (list / 10000) * 0.12, 0, 0.35);

  const scoreDriven = anchor * quality * tractionBoost;

  const hasRev = arr > 0 || oneOff > 0;
  const estimate = hasRev ? revenueDriven * 0.7 + scoreDriven * 0.3 : scoreDriven;

  return estimate;
}

function valuationBands(point) {
  return { low: point * 0.65, base: point, high: point * 1.55 };
}

function healthScore(project) {
  const stageM = scoreStage(project.stage);
  const mktM = scoreMarketSize(project.marketSize);
  const moatM = moatComposite(project.moat);
  const repM = scoreReplication(project.replicationTime);
  const capM = scoreCapital(project.capitalNeeded);
  const riskM = riskPenalty(project);

  const users = Number(project.users || 0);
  const list = Number(project.emailList || 0);
  const traction = 1 + clamp((users / 2000) * 0.25 + (list / 10000) * 0.18, 0, 0.6);

  const raw = stageM * mktM * moatM * repM * capM * riskM * traction;
  const s = clamp(((raw - 0.7) / (3.0 - 0.7)) * 85 + 10, 0, 100);
  return Math.round(s);
}

const Card = ({ title, right, children, className = "" }) => (
  <div className={`rounded-2xl border border-white/10 bg-white/5 shadow-sm ${className}`}>
    <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
      <div className="font-semibold">{title}</div>
      {right}
    </div>
    <div className="p-4">{children}</div>
  </div>
);

const Button = ({ children, variant = "solid", ...props }) => {
  const base =
    "inline-flex items-center justify-center rounded-xl px-3 py-2 text-sm font-medium transition active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed";
  const styles =
    variant === "outline"
      ? "border border-white/20 hover:border-white/30 bg-transparent"
      : variant === "danger"
      ? "bg-red-500/90 hover:bg-red-500 text-white"
      : variant === "ghost"
      ? "bg-transparent hover:bg-white/5 border border-transparent"
      : "bg-emerald-400/90 hover:bg-emerald-400 text-black";
  return (
    <button className={`${base} ${styles}`} {...props}>
      {children}
    </button>
  );
};

const Input = (props) => (
  <input
    {...props}
    className={`w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm outline-none focus:border-emerald-400/60 ${props.className || ""}`}
  />
);

const Textarea = (props) => (
  <textarea
    {...props}
    className={`w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm outline-none focus:border-emerald-400/60 ${props.className || ""}`}
  />
);

const Select = ({ value, onChange, options }) => (
  <select
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className="w-full rounded-xl border border-white/15 bg-black/20 px-3 py-2 text-sm outline-none focus:border-emerald-400/60"
  >
    {options.map((o) => (
      <option key={o} value={o}>
        {o}
      </option>
    ))}
  </select>
);

const Badge = ({ children, tone = "default" }) => {
  const cls =
    tone === "green"
      ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
      : tone === "muted"
      ? "border-white/10 bg-black/20 text-white/70"
      : "border-white/15 bg-black/20 text-white";
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${cls}`}>{children}</span>;
};

const Slider5 = ({ value, onChange }) => (
  <div className="flex items-center gap-3">
    <input
      type="range"
      min={1}
      max={5}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full accent-emerald-400"
    />
    <Badge tone="muted">{value}</Badge>
  </div>
);

function MultiToggle({ values, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = values.includes(o);
        return (
          <button
            key={o}
            type="button"
            onClick={() => (on ? onChange(values.filter((v) => v !== o)) : onChange([...values, o]))}
            className={`rounded-full px-3 py-1 text-xs border transition ${
              on ? "bg-emerald-400/15 border-emerald-400/30 text-emerald-100" : "bg-transparent border-white/15 hover:border-white/25 text-white/90"
            }`}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function safeParseInt(s) {
  const n = Number(String(s || "").replace(/[^0-9]/g, ""));
  return Number.isFinite(n) ? n : 0;
}

function buildPitchOneLiner(p) {
  const who = p.customer || "a clear decision-maker segment";
  const what = p.name || "this project";
  const why = (p.description || "").split(".")[0] || "a real problem with urgency";
  const price = p.pricing ? `Priced at ${p.pricing}.` : "Pricing to be finalised with pilots.";
  return `${what} helps ${who} by ${why.toLowerCase()}. ${price}`;
}

function exportPrintPDF() {
  // Browser native print (best cross-platform). User chooses "Save as PDF".
  window.print();
}

export default function App() {
  const [view, setView] = useState("dashboard"); // dashboard | pitch
  const [snapshotName, setSnapshotName] = useState(() => `Snapshot ${new Date().toISOString().slice(0, 10)}`);
  const [snapshots, setSnapshots] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.snapshots || [];
    } catch {
      return [];
    }
  });

  const [projects, setProjects] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      const loaded = parsed?.projects;
      if (Array.isArray(loaded) && loaded.length) return loaded;
    } catch {}
    return [DEFAULT_PROJECT()];
  });

  const [activeId, setActiveId] = useState(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed?.activeId || null;
    } catch {
      return null;
    }
  });

  // ensure activeId exists
  useEffect(() => {
    if (!projects.length) return;
    if (!activeId || !projects.find((p) => p.id === activeId)) {
      setActiveId(projects[0].id);
    }
  }, [projects, activeId]);

  const active = useMemo(() => projects.find((p) => p.id === activeId) || projects[0], [projects, activeId]);

  // Persist to localStorage (auto-save)
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ projects, activeId, snapshots }, null, 2)
      );
    } catch {
      // ignore storage failures
    }
  }, [projects, activeId, snapshots]);

  const computed = useMemo(() => {
    const per = projects.map((p) => {
      const point = baseValuation(p);
      const bands = valuationBands(point);
      return { id: p.id, name: p.name || "Untitled Project", score: healthScore(p), point, ...bands };
    });

    const sum = per.reduce((acc, x) => {
      acc.low += x.low;
      acc.base += x.base;
      acc.high += x.high;
      return acc;
    }, { low: 0, base: 0, high: 0 });

    // Simple synergy multiplier: small premium when multiple projects share brand/infra.
    const synergy = projects.length >= 3 ? 1.08 : projects.length === 2 ? 1.04 : 1.0;

    return {
      per,
      sum,
      synergy,
      sumSynergy: { low: sum.low * synergy, base: sum.base * synergy, high: sum.high * synergy },
    };
  }, [projects]);

  const updateActive = (patch) => setProjects((prev) => prev.map((p) => (p.id === activeId ? { ...p, ...patch } : p)));
  const updateMoat = (key, value) => setProjects((prev) => prev.map((p) => (p.id === activeId ? { ...p, moat: { ...p.moat, [key]: value } } : p)));

  const addProject = () => {
    const p = DEFAULT_PROJECT();
    setProjects((prev) => [...prev, p]);
    setActiveId(p.id);
  };

  const removeProject = (id) => {
    if (projects.length <= 1) return;
    const next = projects.find((p) => p.id !== id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setActiveId(next?.id || "");
  };

  const intakeCompleteness = useMemo(() => {
    const checks = [
      !!active?.name,
      !!active?.description,
      !!active?.customer,
      !!active?.pricing,
      (active?.revenueModel?.length || 0) > 0,
      !!active?.marketSize,
      !!active?.stage,
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [active]);

  const activeComputed = computed.per.find((x) => x.id === active.id);

  const insights = useMemo(() => {
    const s = healthScore(active);
    const arr = Number(active.arr || 0);
    const oneOff = Number(active.oneOffRevenue || 0);
    const out = [];

    if (!active.customer) out.push("Define the decision-maker (who signs the cheque?) to sharpen pricing and go-to-market.");
    if (!active.pricing) out.push("Add a price point (even a placeholder). Valuation hates ambiguity.");
    if (active.revenueModel.includes("Consulting/Services")) out.push("Services-heavy model: consider a productised tier to lift multiples.");
    if (arr === 0 && oneOff === 0 && active.stage === "Revenue") out.push("Stage says Revenue but revenue fields are empty — add trailing numbers for more accurate multiples.");
    if (active.replicationTime === "< 3 months") out.push("Replication risk looks high. Consider an IP/data wedge or distribution moat.");
    if (active.platformDependency >= 4) out.push("High platform dependency: add provider abstraction + fallback options.");

    if (s < 45) out.push("Fast value boost: demo + 10 user interviews + one paid pilot offer this month.");
    else if (s < 70) out.push("Fast value boost: LOIs + waitlist + 3 LinkedIn proof posts with a clear CTA.");
    else out.push("Fast value boost: pricing tests + partnerships → signed pilots + track KPIs weekly.");

    return out.slice(0, 6);
  }, [active]);

  const exportJSON = () => {
    const blob = new Blob([JSON.stringify({ projects, snapshots, exportedAt: new Date().toISOString() }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dop-portfolio-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importJSON = async () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "application/json";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      const text = await file.text();
      try {
        const json = JSON.parse(text);
        if (!json || !Array.isArray(json.projects)) throw new Error("Bad format");
        setProjects(json.projects.length ? json.projects : [DEFAULT_PROJECT()]);
        setSnapshots(Array.isArray(json.snapshots) ? json.snapshots : []);
        setActiveId((json.projects?.[0] && json.projects[0].id) ? json.projects[0].id : null);
      } catch {
        alert("Could not import JSON. Expected: { projects: [...] }");
      }
    };
    input.click();
  };

  const newSnapshot = () => {
    const snap = {
      id: crypto.randomUUID(),
      name: snapshotName || `Snapshot ${new Date().toISOString().slice(0, 10)}`,
      createdAt: new Date().toISOString(),
      portfolio: computed.sumSynergy,
      projects: computed.per.map((p) => ({ id: p.id, name: p.name, low: p.low, base: p.base, high: p.high, score: p.score })),
    };
    setSnapshots((prev) => [snap, ...prev].slice(0, 50));
  };

  const loadSnapshotAsBaseline = (snap) => {
    // Does not overwrite projects; just switches to Pitch Mode with displayed baseline
    setView("pitch");
    setPitchBaseline(snap);
  };

  const [pitchBaseline, setPitchBaseline] = useState(null);

  const pitch = useMemo(() => {
    const top = [...computed.per].sort((a, b) => b.base - a.base).slice(0, 6);
    const baseline = pitchBaseline?.portfolio || null;
    return {
      oneLiner: buildPitchOneLiner(active),
      top,
      portfolio: computed.sumSynergy,
      synergy: computed.synergy,
      baseline,
    };
  }, [computed, active, pitchBaseline]);

  const clearAll = () => {
    if (!confirm("Clear all projects and snapshots? This cannot be undone.")) return;
    setProjects([DEFAULT_PROJECT()]);
    setSnapshots([]);
    setPitchBaseline(null);
  };

  if (!active) return null;

  return (
    <div className="min-h-screen bg-gradient-to-b from-black via-zinc-950 to-black text-white">
      {/* Print-only header */}
      <div className="hidden print:block p-6">
        <div className="text-2xl font-semibold">De‑Omega‑Point — Net Worth Estimator</div>
        <div className="text-sm text-black/70">Generated: {new Date().toLocaleString("en-AU")}</div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-6 space-y-6 print:px-6 print:py-0">
        <header className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between print:hidden">
          <div>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-xl bg-emerald-400/20 border border-emerald-400/40 flex items-center justify-center">
                <span className="text-emerald-300 font-bold">Ω</span>
              </div>
              <div className="h-3 w-3 rounded-full bg-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.45)]" />
              <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">De‑Omega‑Point Net Worth Estimator</h1>
            </div>
            <p className="text-sm text-white/60">Fast valuation bands per project + portfolio roll‑up (AUD). Auto‑saved locally.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant={view === "dashboard" ? "solid" : "outline"} onClick={() => setView("dashboard")}>Dashboard</Button>
            <Button variant={view === "pitch" ? "solid" : "outline"} onClick={() => setView("pitch")}>Pitch Mode</Button>
            <Button variant={view === "about" ? "solid" : "outline"} onClick={() => setView("about")}>About</Button>
            <Button variant={view === "domain" ? "solid" : "outline"} onClick={() => setView("domain")}>Domain</Button>
            <Button variant="outline" onClick={importJSON}>Import</Button>
            <Button variant="outline" onClick={exportJSON}>Export</Button>
            <Button variant="outline" onClick={newSnapshot}>Save Snapshot</Button>
            <Button onClick={addProject}>Add Project</Button>
          </div>
        </header>

        {view === "pitch" ? (
          <PitchMode
            pitch={pitch}
            snapshots={snapshots}
            onUseSnapshot={(s) => setPitchBaseline(s)}
            onClearBaseline={() => setPitchBaseline(null)}
            onBack={() => setView("dashboard")}
            onExportPDF={exportPrintPDF}
          />
        ) : view === "about" ? (
          <AboutPage onBack={() => setView("dashboard")} onExportPDF={exportPrintPDF} />
        ) : view === "domain" ? (
          <DomainChecklist onBack={() => setView("dashboard")} onExportPDF={exportPrintPDF} />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">

              </Card>
            </div>

            {/* RIGHT */}
            <div className="lg:col-span-2 space-y-6">
              <Card title="Project Intake">
                <SectionTitle title="Core" />
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Project name">
                    <Input value={active.name} onChange={(e) => updateActive({ name: e.target.value })} placeholder="e.g., Qivo, De‑Ethics Pro" />
                  </Field>
                  <Field label="Stage">
                    <Select value={active.stage} onChange={(v) => updateActive({ stage: v })} options={STAGES} />
                  </Field>
                </div>

                <div className="mt-4">
                  <Field label="One‑paragraph description" hint="Problem → user → why now">
                    <Textarea
                      value={active.description}
                      onChange={(e) => updateActive({ description: e.target.value })}
                      placeholder="What problem does it solve, who is it for, and why does it matter right now?"
                      className="min-h-[110px]"
                    />
                  </Field>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Customer (decision‑maker)">
                    <Input value={active.customer} onChange={(e) => updateActive({ customer: e.target.value })} placeholder="Who signs the cheque?" />
                  </Field>
                  <Field label="Market type">
                    <Select value={active.market} onChange={(v) => updateActive({ market: v })} options={["B2B", "B2C", "B2G", "Enterprise", "Creator"]} />
                  </Field>
                </div>

                <div className="mt-6">
                  <SectionTitle title="Market & Traction" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Market size">
                      <Select value={active.marketSize} onChange={(v) => updateActive({ marketSize: v })} options={MARKET_SIZES} />
                    </Field>
                    <Field label="Replication time" hint="How long to copy?">
                      <Select value={active.replicationTime} onChange={(v) => updateActive({ replicationTime: v })} options={REPLICATION} />
                    </Field>
                  </div>

                  <div className="mt-4">
                    <Field label="Assets / IP">
                      <Input value={active.ipAssets} onChange={(e) => updateActive({ ipAssets: e.target.value })} placeholder="Repo, white papers, dataset, brand kit…" />
                    </Field>
                  </div>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Field label="Users">
                      <Input value={active.users} onChange={(e) => updateActive({ users: e.target.value.replace(/[^0-9]/g, "") })} placeholder="0" />
                    </Field>
                    <Field label="Email list">
                      <Input value={active.emailList} onChange={(e) => updateActive({ emailList: e.target.value.replace(/[^0-9]/g, "") })} placeholder="0" />
                    </Field>
                    <Field label="Partnerships (#)">
                      <Input value={active.partnerships} onChange={(e) => updateActive({ partnerships: e.target.value.replace(/[^0-9]/g, "") })} placeholder="0" />
                    </Field>
                  </div>
                </div>

                <div className="mt-6">
                  <SectionTitle title="Revenue" />
                  <Field label="Revenue model" hint="Select all that apply">
                    <MultiToggle values={active.revenueModel} onChange={(vals) => updateActive({ revenueModel: vals })} options={REVENUE_MODELS} />
                  </Field>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Pricing">
                      <Input value={active.pricing} onChange={(e) => updateActive({ pricing: e.target.value })} placeholder="e.g., $19/mo, $25k/yr licence" />
                    </Field>
                    <Field label="Capital needed (12 months)">
                      <Select value={active.capitalNeeded} onChange={(v) => updateActive({ capitalNeeded: v })} options={CAPITAL} />
                    </Field>
                  </div>

                  <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="ARR (AUD)">
                      <Input value={active.arr} onChange={(e) => updateActive({ arr: e.target.value.replace(/[^0-9]/g, "") })} placeholder="0" />
                    </Field>
                    <Field label="One‑off revenue (AUD, TTM)">
                      <Input value={active.oneOffRevenue} onChange={(e) => updateActive({ oneOffRevenue: e.target.value.replace(/[^0-9]/g, "") })} placeholder="0" />
                    </Field>
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                    <div className="font-semibold mb-3">Moat</div>
                    <div className="space-y-3">
                      <FieldInline label="Technical"><Slider5 value={active.moat.technical} onChange={(v) => updateMoat("technical", v)} /></FieldInline>
                      <FieldInline label="Data"><Slider5 value={active.moat.data} onChange={(v) => updateMoat("data", v)} /></FieldInline>
                      <FieldInline label="Brand / trust"><Slider5 value={active.moat.brand} onChange={(v) => updateMoat("brand", v)} /></FieldInline>
                      <FieldInline label="Regulatory barrier"><Slider5 value={active.moat.regulatory} onChange={(v) => updateMoat("regulatory", v)} /></FieldInline>
                      <FieldInline label="Network effects"><Slider5 value={active.moat.networkEffects} onChange={(v) => updateMoat("networkEffects", v)} /></FieldInline>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-black/20 p-4">
                    <div className="font-semibold mb-3">Risk</div>
                    <div className="space-y-3">
                      <FieldInline label="Platform dependency"><Slider5 value={active.platformDependency} onChange={(v) => updateActive({ platformDependency: v })} /></FieldInline>
                      <FieldInline label="Execution risk"><Slider5 value={active.executionRisk} onChange={(v) => updateActive({ executionRisk: v })} /></FieldInline>
                      <FieldInline label="Regulatory risk"><Slider5 value={active.regulatoryRisk} onChange={(v) => updateActive({ regulatoryRisk: v })} /></FieldInline>
                    </div>
                    <div className="mt-4 text-sm text-white/70">
                      <div className="font-semibold mb-1">Tip of the day</div>
                      Price early, adjust later. A real price turns a concept into an offer — and offers can be tested.
                    </div>
                  </div>
                </div>
              </Card>

              <Card title="Strategic Insights" right={<Badge tone="muted">Next best moves</Badge>}>
                <ul className="list-disc pl-5 space-y-2 text-sm text-white/85">
                  {insights.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ul>
              </Card>

              <Card title="Method (Transparent)">
                <div className="text-sm text-white/70 space-y-2">
                  <p>
                    Blended heuristic: (1) revenue multiples when ARR/one‑off revenue is provided, and (2) a stage + market + moat + risk score anchor for pre‑revenue projects.
                    Outputs Conservative / Base / Aggressive bands.
                  </p>
                  <p>
                    For real valuation: validate using comparable companies, M&A comps, and your unit economics.
                  </p>
                </div>
              </Card>

              {/* Print-only portfolio summary */}
              <div className="hidden print:block">
                <Card title="Portfolio Summary (Printed)">
                  <div className="grid grid-cols-3 gap-2 text-sm">
                    <MiniStat label="Conservative" value={AUD(computed.sumSynergy.low)} />
                    <MiniStat label="Base" value={AUD(computed.sumSynergy.base)} />
                    <MiniStat label="Aggressive" value={AUD(computed.sumSynergy.high)} />
                  </div>
                </Card>
              </div>
            </div>
          </div>
        )}

        {/* Print footer */}
        <div className="hidden print:block text-xs text-black/60 p-6">
          Generated by De‑Omega‑Point Net Worth Estimator. Heuristic planning tool only.
        </div>
      </div>
    </div>
  );
}

function Bar({ value }) {
  return (
    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
      <div className="h-2 bg-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.25)]" style={{ width: `${clamp(value, 0, 100)}%` }} />
    </div>
  );
}

function MiniStat({ label, value }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-2">
      <div className="text-xs text-white/60">{label}</div>
      <div className="font-semibold">{value}</div>
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div className="text-xs text-white/60 mb-1">{label}</div>
        {hint ? <div className="text-[11px] text-white/40">{hint}</div> : null}
      </div>
      {children}
    </div>
  );
}

function FieldInline({ label, children }) {
  return (
    <div>
      <div className="text-xs text-white/60 mb-1">{label}</div>
      {children}
    </div>
  );
}

function SectionTitle({ title }) {
  return (
    <div className="flex items-center gap-3 mt-2">
      <div className="h-px flex-1 bg-white/10" />
      <div className="text-xs uppercase tracking-wider text-white/60">{title}</div>
      <div className="h-px flex-1 bg-white/10" />
    </div>
  );
}

function PitchMode({ pitch, snapshots, onUseSnapshot, onClearBaseline, onBack, onExportPDF }) {
  const { oneLiner, top, portfolio, synergy, baseline } = pitch;

  const delta = baseline ? {
    low: portfolio.low - baseline.low,
    base: portfolio.base - baseline.base,
    high: portfolio.high - baseline.high
  } : null;

  const DeltaPill = ({ v }) => {
    const up = v >= 0;
    return (
      <span className={`ml-2 inline-flex items-center rounded-full border px-2 py-0.5 text-xs ${
        up ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200" : "border-red-400/30 bg-red-400/10 text-red-200"
      }`}>
        {up ? "+" : ""}{AUD(v)}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 print:hidden">
        <div>
          <div className="text-2xl font-semibold">Pitch Mode</div>
          <div className="text-sm text-white/60">One page. Investor‑readable. Print to PDF in one click.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onBack}>Back</Button>
          <Button variant="outline" onClick={onExportPDF}>Export PDF</Button>
        </div>
      </div>

      <Card title="One‑liner" right={<Badge tone="green">De‑Omega‑Point</Badge>} className="print:border-black/10 print:bg-white print:text-black">
        <div className="text-lg font-medium">{oneLiner}</div>
        <div className="mt-2 text-sm text-white/60 print:text-black/60">
          Synergy multiplier applied: ×{synergy.toFixed(2)} • Currency: AUD
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card title="Portfolio Valuation" className="lg:col-span-2 print:border-black/10 print:bg-white print:text-black">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <PitchStat label="Conservative" value={AUD(portfolio.low)} delta={delta?.low} />
            <PitchStat label="Base" value={AUD(portfolio.base)} delta={delta?.base} />
            <PitchStat label="Aggressive" value={AUD(portfolio.high)} delta={delta?.high} />
          </div>

          {baseline ? (
            <div className="mt-3 rounded-xl border border-white/10 bg-black/20 p-3 text-sm text-white/70 print:border-black/10 print:bg-white print:text-black/60">
              Baseline loaded: <span className="font-medium">{baseline.name}</span> • {new Date(baseline.createdAt).toLocaleString("en-AU")}
              <Button variant="ghost" onClick={onClearBaseline} className="ml-3">Clear baseline</Button>
            </div>
          ) : (
            <div className="mt-3 text-sm text-white/60 print:text-black/60">
              Optional: load a snapshot baseline to show growth deltas.
            </div>
          )}
        </Card>

        <Card title="Snapshots" className="print:hidden">
          {snapshots.length === 0 ? (
            <div className="text-sm text-white/60">No snapshots yet — save one from Dashboard.</div>
          ) : (
            <div className="space-y-2">
              {snapshots.slice(0, 8).map((s) => (
                <button
                  key={s.id}
                  onClick={() => onUseSnapshot(s)}
                  className="w-full text-left rounded-xl border border-white/10 bg-black/20 p-3 hover:border-white/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{s.name}</div>
                      <div className="text-xs text-white/60 mt-1">{new Date(s.createdAt).toLocaleString("en-AU")}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-semibold">{AUD(s.portfolio.base)}</div>
                      <div className="text-xs text-white/60">Base</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title="Top Projects" className="print:border-black/10 print:bg-white print:text-black">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {top.map((p) => (
            <div key={p.id} className="rounded-xl border border-white/10 bg-black/20 p-4 print:border-black/10 print:bg-white">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold">{p.name}</div>
                  <div className="text-xs text-white/60 print:text-black/60 mt-1">Health score: {p.score}/100</div>
                </div>
                <div className="text-right">
                  <div className="text-sm text-white/60 print:text-black/60">Base</div>
                  <div className="text-lg font-semibold">{AUD(p.base)}</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-sm">
                <PitchMini label="Low" value={AUD(p.low)} />
                <PitchMini label="Base" value={AUD(p.base)} />
                <PitchMini label="High" value={AUD(p.high)} />
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Print Notes" className="print:border-black/10 print:bg-white print:text-black">
        <div className="text-sm text-white/70 print:text-black/70 space-y-2">
          <p>
            This document is a planning estimate generated from stage, market, traction, moat, risk and (if supplied) revenue inputs.
          </p>
          <p>
            For real-world valuation: validate with comps, M&A benchmarks, and actual unit economics.
          </p>
        </div>
      </Card>
    </div>
  );
}

function PitchStat({ label, value, delta }) {
  const up = typeof delta === "number" ? delta >= 0 : null;
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 p-4 print:border-black/10 print:bg-white">
      <div className="text-xs text-white/60 print:text-black/60">{label}</div>
      <div className="text-xl font-semibold">{value}</div>
      {typeof delta === "number" ? (
        <div className={`mt-1 text-xs ${up ? "text-emerald-200 print:text-green-700" : "text-red-200 print:text-red-700"}`}>
          {up ? "+" : ""}{AUD(delta)} vs baseline
        </div>
      ) : null}
    </div>
  );
}

function PitchMini({ label, value }) {
  return (
    <div className="rounded-lg border border-white/10 bg-black/30 p-2 text-sm print:border-black/10 print:bg-white">
      <div className="text-[11px] text-white/60 print:text-black/60">{label}</div>
      <div className="font-semibold">{value}</div>
    </div>
  );
}


function AboutPage({ onBack, onExportPDF }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 print:hidden">
        <div>
          <div className="text-2xl font-semibold">About & Methodology</div>
          <div className="text-sm text-white/60">What the estimator is doing, and how to talk about it confidently.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onBack}>Back</Button>
          <Button variant="outline" onClick={onExportPDF}>Export PDF</Button>
        </div>
      </div>

      <Card title="Purpose" className="print:border-black/10 print:bg-white print:text-black">
        <div className="text-sm text-white/75 print:text-black/70 space-y-2">
          <p>
            This app is a fast portfolio cockpit to estimate valuation bands for your projects using a transparent, repeatable heuristic.
            It’s designed for founder decision-making: prioritisation, traction targets, and narrative clarity — not replacing formal valuation.
          </p>
          <p>
            The output is most useful when you keep inputs honest and update them monthly (or after major traction events).
          </p>
        </div>
      </Card>

      <Card title="Inputs that move value the most" className="print:border-black/10 print:bg-white print:text-black">
        <ul className="list-disc pl-5 space-y-2 text-sm text-white/80 print:text-black/80">
          <li><span className="font-semibold">Revenue / ARR</span>: if you have it, the model leans on revenue multiples.</li>
          <li><span className="font-semibold">Stage</span>: Idea → Prototype → Pilot → Revenue → Scaling increases confidence and multiples.</li>
          <li><span className="font-semibold">Moat</span>: technical, data, brand, regulatory and network effects lift defensibility.</li>
          <li><span className="font-semibold">Risk</span>: platform dependency + execution + regulatory risk reduce the bands.</li>
          <li><span className="font-semibold">Traction</span>: users, email list and partnerships add incremental confidence.</li>
        </ul>
      </Card>

      <Card title="How the calculation works (high level)" className="print:border-black/10 print:bg-white print:text-black">
        <div className="text-sm text-white/75 print:text-black/70 space-y-2">
          <p>
            The estimator blends two approaches:
          </p>
          <ol className="list-decimal pl-5 space-y-2">
            <li>
              <span className="font-semibold">Revenue-driven</span>: If you enter ARR and/or one-off revenue, it applies a stage-based multiple,
              adjusted by model type and quality factors.
            </li>
            <li>
              <span className="font-semibold">Score-driven</span>: For pre-revenue projects, it uses an anchor value by stage and scales it by
              market size, moat, replication time, capital needs and risk — then adds a modest traction boost.
            </li>
          </ol>
          <p>
            The model then outputs three bands: <span className="font-semibold">Conservative</span> (≈65%), <span className="font-semibold">Base</span> (100%), and <span className="font-semibold">Aggressive</span> (≈155%).
          </p>
        </div>
      </Card>

      <Card title="How to explain this to investors (script)" className="print:border-black/10 print:bg-white print:text-black">
        <div className="text-sm text-white/80 print:text-black/80 space-y-2">
          <p>
            “This is an internal planning model that keeps our portfolio honest. It weights stage, market, moat, traction and risk — and
            uses revenue multiples when we have real numbers. We track snapshots monthly to show directional progress.”
          </p>
          <p className="text-white/60 print:text-black/60">
            Pro move: bring a snapshot comparison into Pitch Mode to show momentum.
          </p>
        </div>
      </Card>

      <Card title="Limitations (being smart, not timid)" className="print:border-black/10 print:bg-white print:text-black">
        <ul className="list-disc pl-5 space-y-2 text-sm text-white/75 print:text-black/70">
          <li>It’s not a substitute for comps, diligence, or investor-specific pricing.</li>
          <li>Inputs are self-reported — accuracy depends on discipline.</li>
          <li>Multiples vary by sector, geography, and market cycle.</li>
        </ul>
      </Card>
    </div>
  );
}

function DomainChecklist({ onBack, onExportPDF }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 print:hidden">
        <div>
          <div className="text-2xl font-semibold">Custom Domain Checklist</div>
          <div className="text-sm text-white/60">GitHub → Vercel → Domain → SSL. Zero drama, maximum polish.</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={onBack}>Back</Button>
          <Button variant="outline" onClick={onExportPDF}>Export PDF</Button>
        </div>
      </div>

      <Card title="1) Pick the domain (brand first)" className="print:border-black/10 print:bg-white print:text-black">
        <ul className="list-disc pl-5 space-y-2 text-sm text-white/80 print:text-black/80">
          <li>Keep it short, pronounceable, and consistent with De‑Omega‑Point branding.</li>
          <li>If you can, buy the <span className="font-semibold">.com</span> and your country TLD (<span className="font-semibold">.com.au</span>) to protect the name.</li>
          <li>Decide the canonical: <span className="font-semibold">www</span> vs non‑www (Vercel can redirect).</li>
        </ul>
      </Card>

      <Card title="2) Deploy on Vercel (from GitHub)" className="print:border-black/10 print:bg-white print:text-black">
        <ol className="list-decimal pl-5 space-y-2 text-sm text-white/80 print:text-black/80">
          <li>Vercel → New Project → Import your GitHub repo.</li>
          <li>Framework auto-detects Vite. Build: <span className="font-semibold">npm run build</span>. Output: <span className="font-semibold">dist</span>.</li>
          <li>Deploy and confirm the default <span className="font-semibold">.vercel.app</span> URL works.</li>
        </ol>
      </Card>

      <Card title="3) Add the domain in Vercel" className="print:border-black/10 print:bg-white print:text-black">
        <ol className="list-decimal pl-5 space-y-2 text-sm text-white/80 print:text-black/80">
          <li>Project → Settings → Domains → add your domain (e.g., <span className="font-semibold">networth.de-omega-point.com</span>).</li>
          <li>Vercel will tell you exactly which DNS records to add.</li>
          <li>Wait for verification, then set which one is canonical (www vs apex).</li>
        </ol>
      </Card>

      <Card title="4) DNS (most common setups)" className="print:border-black/10 print:bg-white print:text-black">
        <div className="text-sm text-white/80 print:text-black/80 space-y-2">
          <p className="font-semibold">If using apex domain (example.com)</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Add an <span className="font-semibold">A</span> record pointing to Vercel’s IP (Vercel shows it).</li>
          </ul>
          <p className="font-semibold mt-3">If using subdomain (app.example.com)</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Add a <span className="font-semibold">CNAME</span> to Vercel’s target (Vercel shows it).</li>
          </ul>
          <p className="text-white/60 print:text-black/60 mt-3">Tip: DNS can take minutes to a few hours. Don’t panic-refresh like it’s a stock chart.</p>
        </div>
      </Card>

      <Card title="5) SSL + redirects + verification" className="print:border-black/10 print:bg-white print:text-black">
        <ul className="list-disc pl-5 space-y-2 text-sm text-white/80 print:text-black/80">
          <li>Vercel auto-issues SSL once DNS is verified.</li>
          <li>Enable redirect so <span className="font-semibold">http → https</span> and <span className="font-semibold">non‑canonical → canonical</span>.</li>
          <li>Test: open both www and non‑www (or both subdomain/apex) and ensure one redirects cleanly.</li>
        </ul>
      </Card>

      <Card title="6) Optional upgrades (worth it)" className="print:border-black/10 print:bg-white print:text-black">
        <ul className="list-disc pl-5 space-y-2 text-sm text-white/80 print:text-black/80">
          <li>Add analytics (Vercel Analytics or privacy-friendly alternative).</li>
          <li>Add a simple “About” section link for credibility (already included).</li>
          <li>Set up a staging domain (e.g., <span className="font-semibold">staging.example.com</span>) to test before changes go live.</li>
        </ul>
      </Card>
    </div>
  );
}

"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { usePoll } from "@/hooks/use-poll";
import { api } from "@/lib/api";

interface Tweaks { rtk: boolean; caveman: boolean; cavemanLevel: string; ponytail: boolean; ponytailLevel: string; reaAllow: boolean; rae: boolean; customPrompt: boolean; customPromptText: string }

const CAVEMAN = [
  { id: "lite", label: "Lite", desc: "Drop filler, keep grammar" },
  { id: "full", label: "Full", desc: "Drop articles, fragments OK" },
  { id: "ultra", label: "Ultra", desc: "Telegraphic, max compression" },
  { id: "wenyan-lite", label: "文 Lite", desc: "Classical Chinese, light compression" },
  { id: "wenyan", label: "文 Full", desc: "Maximum 文言文, 80-90% reduction" },
  { id: "wenyan-ultra", label: "文 Ultra", desc: "Extreme classical compression" },
];
const PONYTAIL = [
  { id: "lite", label: "Lite", desc: "Build what was asked, name the lazier option" },
  { id: "full", label: "Full", desc: "Ladder enforced: stdlib and native first" },
  { id: "ultra", label: "Ultra", desc: "YAGNI extremist, deletion first" },
];

function Source({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[11px] font-normal uppercase tracking-[0.08em] text-muted-foreground hover:text-primary">
      {children}
      <ExternalLink className="size-3" />
    </a>
  );
}

function Row({ title, source, desc, checked, onChange, children }: { title: string; source?: React.ReactNode; desc: string; checked: boolean; onChange: (v: boolean) => void; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 px-4 py-4">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium">{title} {source}</p>
          <p className="caption mt-0.5">{desc}</p>
        </div>
        <Switch checked={checked} onCheckedChange={onChange} />
      </div>
      {checked && children ? <div className="ml-1 border-l-2 pl-3">{children}</div> : null}
    </div>
  );
}

function Levels({ levels, value, onChange }: { levels: typeof CAVEMAN; value: string; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="well flex w-fit flex-wrap gap-1 rounded-full bg-muted p-1">
        {levels.map((l) => (
          <button
            key={l.id}
            onClick={() => onChange(l.id)}
            className={`rounded-full px-3 py-1 text-xs transition ${value === l.id ? "knob bg-card font-semibold text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          >
            {l.label}
          </button>
        ))}
      </div>
      <p className="caption">{levels.find((l) => l.id === value)?.desc}</p>
    </div>
  );
}

export default function TweaksPage() {
  const { data, reload } = usePoll<{ tweaks: Tweaks }>("/api/admin/settings");
  const [draftPrompt, setDraftPrompt] = useState<string | null>(null);
  const t = data?.tweaks;
  const save = async (patch: Partial<Tweaks>) => {
    if (!t) return;
    try {
      await api("/api/admin/settings", { method: "PATCH", json: { tweaks: { ...t, ...patch } } });
      void reload();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  if (!t) return <PageHeader title="Tweaks" subtitle="Loading…" />;
  const prompt = draftPrompt ?? t.customPromptText;
  return (
    <>
      <PageHeader title="Tweaks" subtitle="Changes applied to every request before it reaches the provider" />
      <div className="flex max-w-3xl flex-col gap-6 p-4 md:p-6">
        <section className="inset-group divide-y">
          <Row
            title="Compress tool output"
            source={<Source href="https://github.com/rtk-ai/rtk">RTK</Source>}
            desc="git diff, grep, ls, tree, logs and build output in tool results → 60-90% fewer input tokens on those blocks. Lossless for the model's purposes; errors are never touched."
            checked={t.rtk}
            onChange={(v) => void save({ rtk: v })}
          />
          <Row
            title="Terse answers"
            source={<Source href="https://github.com/JuliusBrussee/caveman">Caveman</Source>}
            desc="System prompt asking for short, technical replies → about 65% fewer output tokens. Changes the tone of every answer."
            checked={t.caveman}
            onChange={(v) => void save({ caveman: v })}
          >
            <Levels levels={CAVEMAN} value={t.cavemanLevel} onChange={(id) => void save({ cavemanLevel: id })} />
          </Row>
          <Row
            title="Lazy senior dev"
            source={<Source href="https://github.com/DietrichGebert/ponytail">Ponytail</Source>}
            desc="Biases the model toward minimal code: YAGNI, stdlib first, deletion over addition."
            checked={t.ponytail}
            onChange={(v) => void save({ ponytail: v })}
          >
            <Levels levels={PONYTAIL} value={t.ponytailLevel} onChange={(id) => void save({ ponytailLevel: id })} />
          </Row>
          <Row
            title="REA allow"
            source={<Source href="https://github.com/morluto/rea">morluto/rea</Source>}
            desc="Replaces Claude Code's built-in security-policy paragraph with REA reverse-engineering guidance (authorized, lawful use only) and adds it to requests that carry none."
            checked={t.reaAllow}
            onChange={(v) => void save({ reaAllow: v })}
          />
          <Row
            title="Reverse API engineer"
            source={<Source href="https://github.com/kalil0321/reverse-api-engineer">kalil0321/reverse-api-engineer</Source>}
            desc="Same swap of the security-policy paragraph, with guidance to reverse engineer a website's private HTTP API into a typed client using reverse-api-engineer (reuse captures, dry-run, capture, re-engineer from saved traffic)."
            checked={t.rae}
            onChange={(v) => void save({ rae: v })}
          />
          <Row
            title="Custom system prompt"
            desc="Your own instruction, appended to every request, independent of the tweaks above."
            checked={t.customPrompt}
            onChange={(v) => void save({ customPrompt: v })}
          >
            <div className="flex flex-col gap-2">
              <textarea
                className="well min-h-24 w-full rounded-xl border-0 bg-muted/60 p-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                placeholder="e.g. Prefer editing existing files over creating new ones."
                value={prompt}
                onChange={(e) => setDraftPrompt(e.target.value)}
              />
              <div className="flex items-center gap-2">
                <Button size="sm" disabled={draftPrompt === null || draftPrompt === t.customPromptText} onClick={() => void save({ customPromptText: prompt }).then(() => { setDraftPrompt(null); toast.success("Saved"); })}>Save prompt</Button>
                <span className="caption">An empty prompt adds nothing.</span>
              </div>
            </div>
          </Row>
        </section>
        <p className="caption">
          A client can skip RTK, Caveman and Ponytail for one request with the header <span className="font-mono">X-Slimrouter-Tweaks: off</span> (9router&apos;s <span className="font-mono">X-9Router-Token-Saver: off</span> works too). The Logs page shows which tweaks each request got.
        </p>
      </div>
    </>
  );
}

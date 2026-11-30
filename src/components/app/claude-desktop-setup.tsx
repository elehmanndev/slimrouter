"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Copy, MonitorCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { ProviderLogo } from "@/components/app/provider-logo";
import { usePoll } from "@/hooks/use-poll";
import { api } from "@/lib/api";

interface Info { local: boolean; dir: string | null; baseUrl: string; problem: string | null }
type Result =
  | { applied: true; baseUrl: string; file: string; restarted: { ok: boolean; message: string } | null }
  | { applied: false; baseUrl: string; apiKey: string; problem: string | null };

function copy(text: string) {
  void navigator.clipboard.writeText(text);
  toast.success("Copied");
}

function Row({ label, value, secret }: { label: string; value: string; secret?: boolean }) {
  return (
    <div className="grid gap-1">
      <span className="caption">{label}</span>
      <div className="flex items-center gap-2">
        <code className="flex-1 overflow-x-auto rounded-lg bg-muted px-3 py-2 font-mono text-[13px]">{secret ? `${value.slice(0, 12)}…` : value}</code>
        <Button variant="outline" size="icon-sm" onClick={() => copy(value)} aria-label={`Copy ${label}`}><Copy className="size-3.5" /></Button>
      </div>
    </div>
  );
}

/** One button: Claude Desktop → third-party inference → Gateway, pointed at this slimrouter. */
export function ClaudeDesktopSetup({ onKeyCreated }: { onKeyCreated?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}><MonitorCog className="size-3.5" />Set up Claude Desktop</Button>
      {open ? <SetupDialog onClose={() => setOpen(false)} onKeyCreated={onKeyCreated} /> : null}
    </>
  );
}

function SetupDialog({ onClose, onKeyCreated }: { onClose: () => void; onKeyCreated?: () => void }) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const info = usePoll<Info>(`/api/admin/claude-desktop?origin=${encodeURIComponent(origin)}`);
  const [restart, setRestart] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const run = async () => {
    setBusy(true);
    try {
      const r = await api<Result>("/api/admin/claude-desktop", { method: "POST", json: { origin, restart } });
      setResult(r);
      onKeyCreated?.();
      if (r.applied) toast.success(r.restarted?.message || "Claude Desktop configured");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remoteCmd = result && !result.applied ? `npx -y --package https://github.com/elehmanndev/slimrouter/releases/latest/download/slimrouter.tgz slimrouter claude-desktop --url ${result.baseUrl} --key ${result.apiKey}` : "";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <ProviderLogo provider="claude" className="size-8" />
            <DialogTitle>Claude Desktop in gateway mode</DialogTitle>
          </div>
          <DialogDescription>
            Turns on third-party inference in Claude Desktop and points it at this slimrouter with a new API key. Your other saved Desktop configurations stay; switch back any time under Developer → Configure Third-Party Inference.
          </DialogDescription>
        </DialogHeader>

        {!result && info.data ? (
          info.data.local ? (
            <div className="flex flex-col gap-3 text-sm">
              <p>slimrouter runs on this computer, so it can write the configuration itself to <span className="font-mono text-[13px]">{info.data.dir}</span>.</p>
              {info.data.problem ? <p className="text-destructive">{info.data.problem}</p> : null}
              <label className="flex items-center gap-2"><Switch checked={restart} onCheckedChange={setRestart} />Restart Claude Desktop afterwards</label>
            </div>
          ) : (
            <div className="flex flex-col gap-2 text-sm">
              <p>slimrouter runs on a server, so it cannot touch the app on your computer. Create the key here, then run the command it gives you on the computer with Claude Desktop (needs Node 22).</p>
              {info.data.problem ? <p className="text-destructive">{info.data.problem}</p> : null}
            </div>
          )
        ) : null}

        {result?.applied ? (
          <div className="flex flex-col gap-3 text-sm">
            <p>Done. Claude Desktop now uses <span className="font-mono">{result.baseUrl}</span>.</p>
            {result.restarted && !result.restarted.ok ? <p className="text-muted-foreground">{result.restarted.message}</p> : null}
            <p className="caption">On the sign-in screen pick the third-party option. The model list comes from this gateway; Desktop only shows Claude model ids and combos named after Claude models.</p>
          </div>
        ) : null}

        {result && !result.applied ? (
          <div className="flex flex-col gap-3">
            <Row label="Run on the computer with Claude Desktop" value={remoteCmd} secret={false} />
            <p className="caption">Or fill in Developer → Configure Third-Party Inference → Gateway by hand:</p>
            <Row label="Gateway base URL" value={result.baseUrl} />
            <Row label="Gateway API key (shown once)" value={result.apiKey} secret />
            <Row label="Gateway auth scheme" value="bearer" />
          </div>
        ) : null}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{result ? "Close" : "Cancel"}</Button>
          {!result ? <Button disabled={busy || !info.data || (info.data.local && !!info.data.problem)} onClick={() => void run()}>{info.data?.local ? "Configure Claude Desktop" : "Create key"}</Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

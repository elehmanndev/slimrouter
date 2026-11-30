"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ArrowUpCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePoll } from "@/hooks/use-poll";
import { api } from "@/lib/api";

interface UpdateInfo { current: string; latest: string | null; available: boolean; notes: string[]; mode: "local" | "docker" }

async function waitForVersion(target: string, tries = 60) {
  for (let i = 0; i < tries; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    try {
      const r = await fetch("/api/admin/update", { credentials: "same-origin" });
      if (r.ok && (await r.json()).current === target) return true;
    } catch {
      /* restarting */
    }
  }
  return false;
}

/** Shown on every dashboard page when a newer slimrouter (new models, fixes) is published. */
export function UpdateBanner() {
  // The server reads the release at most once a day; this only asks the server.
  const info = usePoll<UpdateInfo>("/api/admin/update", 6 * 60 * 60 * 1000);
  const [busy, setBusy] = useState(false);
  const d = info.data;
  if (!d?.available || !d.latest) return null;
  const run = async () => {
    setBusy(true);
    try {
      await api("/api/admin/update", { method: "POST" });
      toast.message(`Updating to ${d.latest}…`);
      if (await waitForVersion(d.latest!)) {
        toast.success(`slimrouter ${d.latest} is running`);
        location.reload();
      } else toast.error("The update is taking long. Check the terminal or run: slimrouter update");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-primary/5 px-4 py-2.5 text-sm md:px-6">
      <ArrowUpCircle className="size-4 text-primary" />
      <span className="font-medium">slimrouter {d.latest} is available</span>
      <span className="caption">you have {d.current}{d.notes.length ? ` · ${d.notes.slice(0, 3).join(" · ")}` : ""}</span>
      <div className="ml-auto">
        {d.mode === "local" ? (
          <Button size="sm" disabled={busy} onClick={() => void run()}>{busy ? <Loader2 className="size-3.5 animate-spin" /> : null}Update now</Button>
        ) : (
          <span className="caption">Docker: pull <span className="font-mono">ghcr.io/elehmanndev/slimrouter:latest</span> and recreate the container</span>
        )}
      </div>
    </div>
  );
}

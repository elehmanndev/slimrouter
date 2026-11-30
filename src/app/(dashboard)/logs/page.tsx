"use client";

import { Fragment, useState } from "react";
import { RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/stat";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePoll } from "@/hooks/use-poll";
import { fmtNum, fmtUsd } from "@/lib/format";

interface EventRow { id: number; ts: string; level: "info" | "warn" | "error"; source: string; message: string; connection_id: string | null }
interface RequestRow { id: number; ts: string; provider: string; model: string; requested_model: string | null; connection_id: string | null; api_key_id: string | null; endpoint: string | null; status: string; http_status: number | null; prompt_tokens: number; completion_tokens: number; cached_tokens: number; cost: number; duration_ms: number | null; error: string | null; tweaks: string | null }
interface Named { id: string; name: string }

const time = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const levelBadge = (l: EventRow["level"]) => (l === "error" ? <Badge variant="destructive">error</Badge> : l === "warn" ? <Badge variant="secondary">warn</Badge> : <Badge variant="outline">info</Badge>);

export default function LogsPage() {
  const [kind, setKind] = useState<"requests" | "events">("requests");
  const [level, setLevel] = useState<"all" | "warn">("all");
  const [q, setQ] = useState("");
  const qs = new URLSearchParams({ kind, limit: "300", ...(level === "warn" ? { level: "warn" } : {}), ...(q ? { q } : {}) }).toString();
  const logs = usePoll<(EventRow | RequestRow)[]>(`/api/admin/logs?${qs}`, 10000);
  const conns = usePoll<Named[]>("/api/admin/connections");
  const keys = usePoll<Named[]>("/api/admin/keys");
  const nameOf = (list: Named[] | null, id: string | null) => (id ? list?.find((x) => x.id === id)?.name || "deleted" : "–");
  const rows = logs.data || [];
  return (
    <>
      <PageHeader
        title="Logs"
        subtitle={kind === "requests" ? "Every request through the gateway, newest first" : "What slimrouter did on its own: token refreshes, quota guard, sign-ins, updates"}
        actions={<Button variant="outline" size="sm" onClick={() => void logs.reload()}><RefreshCw className={`size-3.5 ${logs.loading ? "animate-spin" : ""}`} />Refresh</Button>}
      />
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <div className="flex flex-wrap items-center gap-2">
          <Tabs value={kind} onValueChange={(v) => setKind(v as typeof kind)}>
            <TabsList>
              <TabsTrigger value="requests">Requests</TabsTrigger>
              <TabsTrigger value="events">Events</TabsTrigger>
            </TabsList>
          </Tabs>
          <Tabs value={level} onValueChange={(v) => setLevel(v as typeof level)}>
            <TabsList>
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="warn">{kind === "requests" ? "Errors" : "Warnings and errors"}</TabsTrigger>
            </TabsList>
          </Tabs>
          <Input className="ml-auto w-64" placeholder={kind === "requests" ? "Filter: model, error…" : "Filter: account, message…"} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        {logs.data && rows.length === 0 ? <EmptyState title="Nothing to show">{q || level !== "all" ? "No entries match the filter." : "Entries appear here as soon as something happens."}</EmptyState> : null}

        {rows.length && kind === "events" ? (
          <div className="inset-group overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">Time</TableHead>
                  <TableHead className="w-20">Level</TableHead>
                  <TableHead className="w-32">Source</TableHead>
                  <TableHead>Message</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(rows as EventRow[]).map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="caption whitespace-nowrap tabular">{time(e.ts)}</TableCell>
                    <TableCell>{levelBadge(e.level)}</TableCell>
                    <TableCell className="font-mono text-xs">{e.source}</TableCell>
                    <TableCell className="text-sm whitespace-pre-wrap break-words">{e.message}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}

        {rows.length && kind === "requests" ? (
          <div className="inset-group overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">Time</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>Account</TableHead>
                  <TableHead>Key</TableHead>
                  <TableHead className="text-right">In</TableHead>
                  <TableHead className="text-right">Out</TableHead>
                  <TableHead className="text-right">Value</TableHead>
                  <TableHead className="text-right">Time</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(rows as RequestRow[]).map((r) => (
                  <Fragment key={r.id}>
                    <TableRow>
                      <TableCell className="caption whitespace-nowrap tabular">{time(r.ts)}</TableCell>
                      <TableCell className="font-mono text-xs">{r.requested_model && r.requested_model.replace(/^[^/]+\//, "") !== r.model ? `${r.requested_model} → ` : ""}{r.provider}/{r.model}</TableCell>
                      <TableCell className="text-sm">{nameOf(conns.data, r.connection_id)}</TableCell>
                      <TableCell className="text-sm">{r.api_key_id ? nameOf(keys.data, r.api_key_id) : "local"}</TableCell>
                      <TableCell className="tabular text-right">{fmtNum(r.prompt_tokens)}</TableCell>
                      <TableCell className="tabular text-right">{fmtNum(r.completion_tokens)}</TableCell>
                      <TableCell className="tabular text-right">{fmtUsd(r.cost)}</TableCell>
                      <TableCell className="tabular text-right">{r.duration_ms ? `${(r.duration_ms / 1000).toFixed(1)}s` : "–"}</TableCell>
                      <TableCell>{r.status === "ok" ? <Badge variant="outline">ok</Badge> : <Badge variant="destructive">{r.http_status || "err"}</Badge>}</TableCell>
                    </TableRow>
                    {r.tweaks ? (
                      <TableRow className="border-t-0">
                        <TableCell />
                        <TableCell colSpan={8} className="pt-0 font-mono text-[11px] text-muted-foreground">tweaks: {r.tweaks}</TableCell>
                      </TableRow>
                    ) : null}
                    {r.error ? (
                      <TableRow className="border-t-0">
                        <TableCell />
                        <TableCell colSpan={8} className="pt-0 text-xs text-destructive whitespace-pre-wrap break-words">{r.error}</TableCell>
                      </TableRow>
                    ) : null}
                  </Fragment>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : null}
      </div>
    </>
  );
}

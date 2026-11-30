"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FsdDraftProgressPanel } from "@/components/pages/admin/fsd-draft-progress-panel";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";

export type AdminFsdRow = {
  id: string;
  number: string;
  status: string;
  partyName: string;
  partyEmail: string;
  projectName: string | null;
  issuedAt: string;
  sentAt: string | null;
  signedPdfKey: string | null;
};

export type FsdProjectOption = {
  leadId: string;
  email: string;
  name: string;
  company: string | null;
  interest: string | null;
  analysisId: string | null;
  analysisDomain: string | null;
  analysisStatus: string | null;
  hasBlueprint: boolean;
  userId: string | null;
};

type Props = {
  fsds: AdminFsdRow[];
  projects: FsdProjectOption[];
  prefillLeadId?: string | null;
};

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  SENT: "Sent",
  SIGNED_RECEIVED: "Signed received",
  VOID: "Void",
};

const selectClassName =
  "mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-sm text-text-primary";

export function AdminFsdsManager({ fsds, projects, prefillLeadId }: Props) {
  const router = useRouter();

  const clients = useMemo(() => {
    const map = new Map<
      string,
      { email: string; name: string; count: number }
    >();
    for (const project of projects) {
      const key = project.email.toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        continue;
      }
      map.set(key, {
        email: project.email,
        name: project.name,
        count: 1,
      });
    }
    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [projects]);

  const prefillProject = useMemo(
    () =>
      prefillLeadId
        ? projects.find((row) => row.leadId === prefillLeadId) ?? null
        : null,
    [prefillLeadId, projects],
  );

  const [clientEmail, setClientEmail] = useState(
    prefillProject?.email.toLowerCase() ?? "",
  );
  const [leadId, setLeadId] = useState(prefillProject?.leadId ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftingId, setDraftingId] = useState<string | null>(null);

  const clientProjects = useMemo(
    () =>
      projects.filter(
        (row) => row.email.toLowerCase() === clientEmail.toLowerCase(),
      ),
    [projects, clientEmail],
  );

  const selectedProject = useMemo(
    () => clientProjects.find((row) => row.leadId === leadId) ?? null,
    [clientProjects, leadId],
  );

  function onClientChange(email: string) {
    setClientEmail(email);
    setLeadId("");
    setError(null);
  }

  async function startDraft() {
    if (!selectedProject) {
      setError("Select a client and their project first");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/fsds", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          leadId: selectedProject.leadId,
          analysisId: selectedProject.analysisId,
        }),
      });
      const body = (await response.json()) as {
        fsd?: { id: string };
        error?: string;
      };
      if (!response.ok || !body.fsd) {
        throw new Error(body.error || "Could not start FSD draft");
      }
      setDraftingId(body.fsd.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start draft");
    } finally {
      setSaving(false);
    }
  }

  const goToDraft = useCallback(
    (id: string) => {
      router.push(`/admin/fsds/${id}`);
      router.refresh();
    },
    [router],
  );

  if (draftingId && selectedProject) {
    return (
      <div className="space-y-6">
        <FsdDraftProgressPanel
          fsdId={draftingId}
          projectLabel={
            selectedProject.analysisDomain ||
            selectedProject.interest ||
            selectedProject.name
          }
          clientLabel={`${selectedProject.name} · ${selectedProject.email}`}
          onReady={goToDraft}
          onCancel={() => {
            setDraftingId(null);
            router.refresh();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <GlassPanel className="space-y-4 p-5">
        <div>
          <h2 className="font-display text-lg font-semibold text-text-primary">
            Create functional specification
          </h2>
          <p className="mt-1 text-sm text-text-muted">
            Pick a registered client, then the build request / blueprint to
            ground the draft. Gemini uses that project context — not a free-typed
            email.
          </p>
        </div>

        {projects.length === 0 ? (
          <p className="rounded-xl border border-border-subtle bg-bg-secondary/50 px-4 py-3 text-sm text-text-muted">
            No client projects yet. Add a lead or implementation request first,
            then create an FSD from here.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="text-text-muted">1. Client</span>
              <select
                className={selectClassName}
                value={clientEmail}
                onChange={(e) => onClientChange(e.target.value)}
              >
                <option value="">Select a registered client…</option>
                {clients.map((client) => (
                  <option key={client.email} value={client.email.toLowerCase()}>
                    {client.name} — {client.email}
                    {client.count > 1 ? ` (${client.count} projects)` : ""}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-sm sm:col-span-2">
              <span className="text-text-muted">2. Project / build request</span>
              <select
                className={selectClassName}
                value={leadId}
                disabled={!clientEmail}
                onChange={(e) => {
                  setLeadId(e.target.value);
                  setError(null);
                }}
              >
                <option value="">
                  {clientEmail
                    ? "Select their project…"
                    : "Choose a client first…"}
                </option>
                {clientProjects.map((project) => {
                  const labelParts = [
                    project.analysisDomain || project.interest || "Build request",
                    project.company,
                    project.hasBlueprint ? "blueprint ready" : null,
                    project.analysisStatus
                      ? `analysis: ${project.analysisStatus}`
                      : null,
                  ].filter(Boolean);
                  return (
                    <option key={project.leadId} value={project.leadId}>
                      {labelParts.join(" · ")}
                    </option>
                  );
                })}
              </select>
            </label>
          </div>
        )}

        {selectedProject ? (
          <div className="rounded-xl border border-border-subtle bg-bg-secondary/40 px-4 py-3 text-sm text-text-muted">
            <p className="font-medium text-text-primary">
              {selectedProject.name} · {selectedProject.email}
            </p>
            <p className="mt-1">
              Context for Gemini:{" "}
              {[
                selectedProject.analysisDomain
                  ? `blueprint ${selectedProject.analysisDomain}`
                  : null,
                selectedProject.hasBlueprint ? "report attached" : "no report yet",
                selectedProject.interest
                  ? `interest: ${selectedProject.interest}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        ) : null}

        {error ? <p className="text-sm text-accent-rose">{error}</p> : null}

        <Button
          type="button"
          size="sm"
          disabled={saving || !selectedProject || projects.length === 0}
          onClick={() => void startDraft()}
        >
          {saving ? "Starting…" : "Start FSD draft"}
        </Button>
      </GlassPanel>

      <GlassPanel className="overflow-hidden p-0">
        <div className="border-b border-border-subtle px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            Recent FSDs
          </h2>
        </div>
        {fsds.length === 0 ? (
          <p className="p-5 text-sm text-text-muted">No FSDs yet.</p>
        ) : (
          <ul className="divide-y divide-border-subtle">
            {fsds.map((row) => (
              <li key={row.id}>
                <Link
                  href={`/admin/fsds/${row.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 no-underline hover:bg-bg-secondary/40"
                >
                  <div>
                    <p className="font-medium text-text-primary">
                      {row.number}
                      {row.projectName ? ` · ${row.projectName}` : ""}
                    </p>
                    <p className="mt-1 text-sm text-text-muted">
                      {row.partyName} · {row.partyEmail}
                    </p>
                  </div>
                  <p className="text-sm text-text-muted">
                    {STATUS_LABEL[row.status] ?? row.status}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </GlassPanel>
    </div>
  );
}

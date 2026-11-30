"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  isTerminalDraftPhase,
  readDraftProgress,
} from "@/lib/fsd/draft-progress";
import {
  normalizeFsdFields,
  type FsdFields,
  type FsdRequirement,
} from "@/lib/fsd/types";
import { FsdDraftProgressPanel } from "@/components/pages/admin/fsd-draft-progress-panel";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import { Badge } from "@/components/ui/badge";

type Props = {
  fsd: {
    id: string;
    number: string;
    status: string;
    partyName: string;
    partyEmail: string;
    partyAddress: string | null;
    adminNotes: string | null;
    fields: Record<string, unknown>;
    signedPdfKey: string | null;
  };
};

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  SENT: "Sent",
  SIGNED_RECEIVED: "Signed received",
  VOID: "Void",
};

export function AdminFsdDetail({ fsd }: Props) {
  const router = useRouter();
  const initial = useMemo(() => normalizeFsdFields(fsd.fields), [fsd.fields]);
  const draft = fsd.status === "DRAFT";
  const initialDraftProgress = useMemo(
    () => readDraftProgress(fsd.fields),
    [fsd.fields],
  );
  const [watchingDraft, setWatchingDraft] = useState(
    () =>
      Boolean(
        initialDraftProgress &&
          !isTerminalDraftPhase(initialDraftProgress.phase),
      ),
  );

  const [partyName, setPartyName] = useState(fsd.partyName);
  const [partyEmail, setPartyEmail] = useState(fsd.partyEmail);
  const [partyAddress, setPartyAddress] = useState(fsd.partyAddress ?? "");
  const [adminNotes, setAdminNotes] = useState(fsd.adminNotes ?? "");
  const [fields, setFields] = useState<FsdFields>(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onDraftReady = useCallback(async () => {
    try {
      const response = await fetch(`/api/admin/fsds/${fsd.id}`);
      const body = (await response.json()) as {
        fsd?: { fields?: unknown };
      };
      if (body.fsd?.fields) {
        setFields(normalizeFsdFields(body.fsd.fields));
      }
    } catch {
      // refresh below still reloads server props
    }
    setWatchingDraft(false);
    router.refresh();
  }, [fsd.id, router]);

  if (watchingDraft) {
    return (
      <FsdDraftProgressPanel
        fsdId={fsd.id}
        projectLabel={initial.projectName || fsd.number}
        clientLabel={`${fsd.partyName} · ${fsd.partyEmail}`}
        onReady={() => {
          void onDraftReady();
        }}
      />
    );
  }

  function updateField<K extends keyof FsdFields>(key: K, value: FsdFields[K]) {
    setFields((prev) => ({ ...prev, [key]: value }));
  }

  function updateRequirement(
    index: number,
    patch: Partial<FsdRequirement>,
  ) {
    setFields((prev) => ({
      ...prev,
      requirements: prev.requirements.map((row, i) =>
        i === index ? { ...row, ...patch } : row,
      ),
    }));
  }

  async function saveDraft() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/fsds/${fsd.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          partyName,
          partyEmail,
          partyAddress: partyAddress || null,
          adminNotes: adminNotes || null,
          fields,
        }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "Save failed");
      setMessage("Draft saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function runAction(action: "approve" | "send" | "void") {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      if (draft && action !== "void") {
        const save = await fetch(`/api/admin/fsds/${fsd.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            partyName,
            partyEmail,
            partyAddress: partyAddress || null,
            adminNotes: adminNotes || null,
            fields,
          }),
        });
        if (!save.ok) {
          const body = (await save.json()) as { error?: string };
          throw new Error(body.error || "Save failed before action");
        }
      }
      const response = await fetch(`/api/admin/fsds/${fsd.id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "Action failed");
      setMessage(
        action === "approve"
          ? "Approved."
          : action === "send"
            ? "Sent to client."
            : "Voided.",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(false);
    }
  }

  async function uploadSigned(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch(`/api/admin/fsds/${fsd.id}/signed`, {
        method: "POST",
        body: form,
      });
      const body = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(body.error || "Upload failed");
      setMessage("Signed PDF filed.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <GlassPanel className="flex flex-wrap items-center justify-between gap-3 p-5">
        <div>
          <Badge variant={fsd.status === "DRAFT" ? "cyan" : "lime"}>
            {STATUS_LABEL[fsd.status] ?? fsd.status}
          </Badge>
          <p className="mt-2 text-sm text-text-muted">
            {fsd.number} · edit requirements, preview PDF, approve, then send.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            href={`/api/admin/fsds/${fsd.id}/pdf`}
            size="sm"
            variant="outline"
          >
            Preview PDF
          </Button>
          {draft ? (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void saveDraft()}
              >
                Save draft
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={busy}
                onClick={() => void runAction("approve")}
              >
                Approve
              </Button>
            </>
          ) : null}
          {fsd.status === "APPROVED" || fsd.status === "SENT" ? (
            <Button
              type="button"
              size="sm"
              disabled={busy}
              onClick={() => void runAction("send")}
            >
              {fsd.status === "SENT" ? "Resend email" : "Send to client"}
            </Button>
          ) : null}
          {fsd.status !== "VOID" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void runAction("void")}
            >
              Void
            </Button>
          ) : null}
        </div>
      </GlassPanel>

      {message ? <p className="text-sm text-brand">{message}</p> : null}
      {error ? <p className="text-sm text-accent-rose">{error}</p> : null}

      <GlassPanel className="space-y-4 p-5">
        <h2 className="font-display text-lg font-semibold text-text-primary">
          Client
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Name"
            value={partyName}
            disabled={!draft}
            onChange={setPartyName}
          />
          <Field
            label="Email"
            value={partyEmail}
            disabled={!draft}
            onChange={setPartyEmail}
          />
          <Field
            label="Address / company"
            value={partyAddress}
            disabled={!draft}
            onChange={setPartyAddress}
            className="sm:col-span-2"
          />
          <label className="block text-sm sm:col-span-2">
            <span className="text-text-muted">Admin notes</span>
            <textarea
              className="mt-1 min-h-20 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary"
              value={adminNotes}
              disabled={!draft}
              onChange={(e) => setAdminNotes(e.target.value)}
            />
          </label>
        </div>
      </GlassPanel>

      <GlassPanel className="space-y-4 p-5">
        <h2 className="font-display text-lg font-semibold text-text-primary">
          Document
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field
            label="Document title"
            value={fields.documentTitle}
            disabled={!draft}
            onChange={(v) => updateField("documentTitle", v)}
          />
          <Field
            label="Project name"
            value={fields.projectName}
            disabled={!draft}
            onChange={(v) => updateField("projectName", v)}
          />
          <Area
            label="Purpose"
            value={fields.purpose}
            disabled={!draft}
            onChange={(v) => updateField("purpose", v)}
            className="sm:col-span-2"
          />
          <Area
            label="Scope"
            value={fields.scope}
            disabled={!draft}
            onChange={(v) => updateField("scope", v)}
            className="sm:col-span-2"
          />
          <Area
            label="Footer note"
            value={fields.footerNote}
            disabled={!draft}
            onChange={(v) => updateField("footerNote", v)}
            className="sm:col-span-2"
          />
        </div>
      </GlassPanel>

      <GlassPanel className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-semibold text-text-primary">
            Requirements
          </h2>
          {draft ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                updateField("requirements", [
                  ...fields.requirements,
                  {
                    id: `FR-${fields.requirements.length + 1}`,
                    name: "New requirement",
                    priority: "must",
                    behavior: "",
                    inputs: "",
                    outputs: "",
                    rules: "",
                  },
                ])
              }
            >
              Add FR
            </Button>
          ) : null}
        </div>
        <div className="space-y-4">
          {fields.requirements.map((req, index) => (
            <div
              key={`${req.id}-${index}`}
              className="space-y-3 rounded-xl border border-border-subtle p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-sm text-brand-cyan">{req.id}</p>
                {draft ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      updateField(
                        "requirements",
                        fields.requirements.filter((_, i) => i !== index),
                      )
                    }
                  >
                    Remove
                  </Button>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Name"
                  value={req.name}
                  disabled={!draft}
                  onChange={(v) => updateRequirement(index, { name: v })}
                />
                <label className="block text-sm">
                  <span className="text-text-muted">Priority</span>
                  <select
                    className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary"
                    value={req.priority}
                    disabled={!draft}
                    onChange={(e) =>
                      updateRequirement(index, {
                        priority: e.target.value as FsdRequirement["priority"],
                      })
                    }
                  >
                    <option value="must">must</option>
                    <option value="should">should</option>
                    <option value="could">could</option>
                  </select>
                </label>
                <Area
                  label="Behavior"
                  value={req.behavior}
                  disabled={!draft}
                  onChange={(v) => updateRequirement(index, { behavior: v })}
                  className="sm:col-span-2"
                />
                <Area
                  label="Inputs"
                  value={req.inputs}
                  disabled={!draft}
                  onChange={(v) => updateRequirement(index, { inputs: v })}
                />
                <Area
                  label="Outputs"
                  value={req.outputs}
                  disabled={!draft}
                  onChange={(v) => updateRequirement(index, { outputs: v })}
                />
                <Area
                  label="Rules"
                  value={req.rules}
                  disabled={!draft}
                  onChange={(v) => updateRequirement(index, { rules: v })}
                  className="sm:col-span-2"
                />
              </div>
            </div>
          ))}
        </div>
      </GlassPanel>

      <ListEditor
        title="Roles"
        disabled={!draft}
        rows={fields.roles}
        columns={[
          { key: "role", label: "Role" },
          { key: "canDo", label: "Can do" },
        ]}
        blank={{ role: "", canDo: "" }}
        onChange={(rows) => updateField("roles", rows)}
      />

      <ListEditor
        title="Screens"
        disabled={!draft}
        rows={fields.screens}
        columns={[
          { key: "name", label: "Screen" },
          { key: "purpose", label: "Purpose" },
          { key: "states", label: "States" },
        ]}
        blank={{ name: "", purpose: "", states: "empty, loading, populated, error" }}
        onChange={(rows) => updateField("screens", rows)}
      />

      <ListEditor
        title="Data model"
        disabled={!draft}
        rows={fields.dataModel}
        columns={[
          { key: "entity", label: "Entity" },
          { key: "fields", label: "Fields" },
          { key: "relationships", label: "Relationships" },
        ]}
        blank={{ entity: "", fields: "", relationships: "" }}
        onChange={(rows) => updateField("dataModel", rows)}
      />

      <ListEditor
        title="Integrations"
        disabled={!draft}
        rows={fields.integrations}
        columns={[
          { key: "system", label: "System" },
          { key: "dataFlow", label: "Data flow" },
        ]}
        blank={{ system: "", dataFlow: "" }}
        onChange={(rows) => updateField("integrations", rows)}
      />

      <GlassPanel className="space-y-4 p-5">
        <h2 className="font-display text-lg font-semibold text-text-primary">
          Lists
        </h2>
        <Area
          label="Non-functional requirements (one per line)"
          value={fields.nfrs.join("\n")}
          disabled={!draft}
          onChange={(v) =>
            updateField(
              "nfrs",
              v
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean),
            )
          }
        />
        <Area
          label="Out of scope (one per line)"
          value={fields.outOfScope.join("\n")}
          disabled={!draft}
          onChange={(v) =>
            updateField(
              "outOfScope",
              v
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean),
            )
          }
        />
        <Area
          label="Assumptions (one per line)"
          value={fields.assumptions.join("\n")}
          disabled={!draft}
          onChange={(v) =>
            updateField(
              "assumptions",
              v
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean),
            )
          }
        />
        <Area
          label="Open questions (one per line)"
          value={fields.openQuestions.join("\n")}
          disabled={!draft}
          onChange={(v) =>
            updateField(
              "openQuestions",
              v
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean),
            )
          }
        />
      </GlassPanel>

      <GlassPanel className="space-y-3 p-5">
        <h2 className="font-display text-lg font-semibold text-text-primary">
          Signed copy
        </h2>
        <p className="text-sm text-text-muted">
          When the client returns the signed PDF, upload it here.
        </p>
        <input
          type="file"
          accept="application/pdf"
          disabled={busy || fsd.status === "DRAFT" || fsd.status === "VOID"}
          onChange={(e) => void uploadSigned(e.target.files?.[0] ?? null)}
        />
        {fsd.signedPdfKey ? (
          <Button
            href={`/api/admin/fsds/${fsd.id}/signed`}
            size="sm"
            variant="outline"
          >
            View filed signed PDF
          </Button>
        ) : null}
      </GlassPanel>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  disabled,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={`block text-sm ${className ?? ""}`}>
      <span className="text-text-muted">{label}</span>
      <input
        className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function Area({
  label,
  value,
  onChange,
  disabled,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={`block text-sm ${className ?? ""}`}>
      <span className="text-text-muted">{label}</span>
      <textarea
        className="mt-1 min-h-24 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}

function ListEditor<T extends Record<string, string>>({
  title,
  rows,
  columns,
  blank,
  disabled,
  onChange,
}: {
  title: string;
  rows: T[];
  columns: Array<{ key: keyof T & string; label: string }>;
  blank: T;
  disabled?: boolean;
  onChange: (rows: T[]) => void;
}) {
  return (
    <GlassPanel className="space-y-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-text-primary">
          {title}
        </h2>
        {!disabled ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange([...rows, { ...blank }])}
          >
            Add row
          </Button>
        ) : null}
      </div>
      <div className="space-y-3">
        {rows.map((row, index) => (
          <div
            key={index}
            className="grid gap-3 rounded-xl border border-border-subtle p-4 sm:grid-cols-[1fr_auto]"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              {columns.map((col) => (
                <Field
                  key={col.key}
                  label={col.label}
                  value={row[col.key] ?? ""}
                  disabled={disabled}
                  onChange={(value) => {
                    const next = rows.map((item, i) =>
                      i === index ? { ...item, [col.key]: value } : item,
                    );
                    onChange(next);
                  }}
                  className={columns.length === 1 ? "sm:col-span-2" : undefined}
                />
              ))}
            </div>
            {!disabled ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="self-end"
                onClick={() => onChange(rows.filter((_, i) => i !== index))}
              >
                Remove
              </Button>
            ) : null}
          </div>
        ))}
        {rows.length === 0 ? (
          <p className="text-sm text-text-muted">No rows yet.</p>
        ) : null}
      </div>
    </GlassPanel>
  );
}

"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { GlassPanel } from "@/components/ui/glass-panel";
import {
  normalizeAgreementFields,
  normalizeNdaFields,
  type AgreementSection,
} from "@/lib/agreements/types";

export type AdminAgreementDetail = {
  id: string;
  number: string;
  kind: "NDA" | "AGREEMENT";
  status: string;
  partyName: string;
  partyEmail: string;
  partyAddress: string | null;
  adminNotes: string | null;
  fields: Record<string, unknown>;
  signedPdfKey: string | null;
};

type Props = {
  agreement: AdminAgreementDetail;
};

const STATUS_LABEL: Record<string, string> = {
  DRAFT: "Draft",
  APPROVED: "Approved",
  SENT: "Sent to client",
  SIGNED_RECEIVED: "Signed copy received",
  VOID: "Void",
};

export function AdminAgreementDetail({ agreement }: Props) {
  const router = useRouter();
  const initial = useMemo(() => {
    return agreement.kind === "NDA"
      ? normalizeNdaFields(agreement.fields)
      : normalizeAgreementFields(agreement.fields);
  }, [agreement.fields, agreement.kind]);

  const [partyName, setPartyName] = useState(agreement.partyName);
  const [partyEmail, setPartyEmail] = useState(agreement.partyEmail);
  const [partyAddress, setPartyAddress] = useState(agreement.partyAddress ?? "");
  const [adminNotes, setAdminNotes] = useState(agreement.adminNotes ?? "");
  const [documentTitle, setDocumentTitle] = useState(initial.documentTitle);
  const [planName, setPlanName] = useState(
    "planName" in initial ? (initial.planName ?? "") : "",
  );
  const [footerNote, setFooterNote] = useState(initial.footerNote);
  const [sections, setSections] = useState<AgreementSection[]>(initial.sections);
  const [status, setStatus] = useState(agreement.status);
  const [signedPdfKey, setSignedPdfKey] = useState(agreement.signedPdfKey);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const isDraft = status === "DRAFT";
  const canApprove = status === "DRAFT";
  const canSend = status === "APPROVED" || status === "SENT";
  const canUpload =
    status === "SENT" || status === "SIGNED_RECEIVED" || status === "APPROVED";

  function updateSection(
    index: number,
    key: "heading" | "body",
    value: string,
  ) {
    setSections((prev) =>
      prev.map((section, i) =>
        i === index ? { ...section, [key]: value } : section,
      ),
    );
  }

  function addSection() {
    setSections((prev) => [
      ...prev,
      {
        heading: `${prev.length + 1}. New section`,
        body: "",
      },
    ]);
  }

  function removeSection(index: number) {
    setSections((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== index),
    );
  }

  function moveSection(index: number, direction: -1 | 1) {
    setSections((prev) => {
      const next = [...prev];
      const target = index + direction;
      if (target < 0 || target >= next.length) return prev;
      const tmp = next[index];
      next[index] = next[target];
      next[target] = tmp;
      return next;
    });
  }

  async function saveDraft() {
    setBusy("save");
    setError(null);
    setMessage(null);
    try {
      const cleaned = sections
        .map((s) => ({
          heading: s.heading.trim(),
          body: s.body.trim(),
        }))
        .filter((s) => s.heading || s.body);
      if (cleaned.length === 0) {
        throw new Error("Add at least one section with content");
      }
      for (const section of cleaned) {
        if (!section.heading || !section.body) {
          throw new Error("Each section needs a heading and body");
        }
      }

      const fields =
        agreement.kind === "NDA"
          ? {
              documentTitle: documentTitle.trim() || "Mutual Non-Disclosure Agreement",
              sections: cleaned,
              footerNote: footerNote.trim(),
            }
          : {
              documentTitle: documentTitle.trim() || "Services Agreement",
              planName: planName.trim() || null,
              sections: cleaned,
              footerNote: footerNote.trim(),
            };

      const response = await fetch(`/api/admin/agreements/${agreement.id}`, {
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
      if (!response.ok) throw new Error(body.error ?? "Could not save");
      setSections(cleaned);
      setMessage("Draft saved. Preview the PDF to confirm.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setBusy(null);
    }
  }

  async function runAction(action: "approve" | "send" | "void") {
    setBusy(action);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/admin/agreements/${agreement.id}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = (await response.json()) as {
        agreement?: { status: string };
        error?: string;
      };
      if (!response.ok || !body.agreement) {
        throw new Error(body.error ?? "Action failed");
      }
      setStatus(body.agreement.status);
      setMessage(
        action === "approve"
          ? "Approved."
          : action === "send"
            ? "Sent to client."
            : "Marked void.",
      );
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  async function uploadSigned(file: File | null) {
    if (!file) return;
    setBusy("upload");
    setError(null);
    setMessage(null);
    try {
      const form = new FormData();
      form.set("file", file);
      const response = await fetch(
        `/api/admin/agreements/${agreement.id}/signed`,
        { method: "POST", body: form },
      );
      const body = (await response.json()) as {
        agreement?: { status: string; signedPdfKey: string | null };
        error?: string;
      };
      if (!response.ok || !body.agreement) {
        throw new Error(body.error ?? "Upload failed");
      }
      setStatus(body.agreement.status);
      setSignedPdfKey(body.agreement.signedPdfKey);
      setMessage("Signed copy filed.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <GlassPanel className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-display text-lg font-semibold text-text-primary">
            {agreement.number}
          </p>
          <p className="text-sm text-text-muted">
            {agreement.kind === "NDA" ? "NDA" : "Services agreement"} ·{" "}
            {STATUS_LABEL[status] ?? status}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            href={`/api/admin/agreements/${agreement.id}/pdf`}
            size="sm"
            variant="outline"
          >
            Preview PDF
          </Button>
          {canApprove ? (
            <Button
              type="button"
              size="sm"
              disabled={busy !== null}
              onClick={() => void runAction("approve")}
            >
              {busy === "approve" ? "Approving…" : "Approve"}
            </Button>
          ) : null}
          {canSend ? (
            <Button
              type="button"
              size="sm"
              disabled={busy !== null}
              onClick={() => void runAction("send")}
            >
              {busy === "send" ? "Sending…" : "Send to client"}
            </Button>
          ) : null}
          {status !== "VOID" ? (
            <Button
              type="button"
              size="sm"
              variant="rose"
              disabled={busy !== null}
              onClick={() => void runAction("void")}
            >
              Void
            </Button>
          ) : null}
        </div>
      </GlassPanel>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-brand">{message}</p> : null}

      <GlassPanel className="space-y-4 p-6">
        <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
          Parties and title
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm text-text-muted sm:col-span-2">
            Document title
            <input
              disabled={!isDraft}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
              value={documentTitle}
              onChange={(e) => setDocumentTitle(e.target.value)}
            />
          </label>
          {agreement.kind === "AGREEMENT" ? (
            <label className="text-sm text-text-muted sm:col-span-2">
              Plan / package name (shown in header)
              <input
                disabled={!isDraft}
                className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
              />
            </label>
          ) : null}
          <label className="text-sm text-text-muted">
            Client name
            <input
              disabled={!isDraft}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
            />
          </label>
          <label className="text-sm text-text-muted">
            Client email
            <input
              disabled={!isDraft}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
              value={partyEmail}
              onChange={(e) => setPartyEmail(e.target.value)}
            />
          </label>
          <label className="text-sm text-text-muted sm:col-span-2">
            Client address
            <input
              disabled={!isDraft}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
              value={partyAddress}
              onChange={(e) => setPartyAddress(e.target.value)}
            />
          </label>
          <label className="text-sm text-text-muted sm:col-span-2">
            Admin notes (internal only — not on the PDF)
            <textarea
              disabled={!isDraft}
              rows={2}
              className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
            />
          </label>
        </div>
      </GlassPanel>

      <GlassPanel className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
              Full document content
            </p>
            <p className="mt-1 text-sm text-text-muted">
              Edit every clause. Add, remove, or reorder sections — all of this
              prints on the PDF.
            </p>
          </div>
          {isDraft ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy !== null}
              onClick={addSection}
            >
              Add section
            </Button>
          ) : null}
        </div>

        <div className="space-y-4">
          {sections.map((section, index) => (
            <div
              key={`section-${index}`}
              className="rounded-xl border border-border-subtle/80 bg-bg-secondary/40 p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
                  Section {index + 1}
                </p>
                {isDraft ? (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy !== null || index === 0}
                      onClick={() => moveSection(index, -1)}
                    >
                      Up
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busy !== null || index === sections.length - 1}
                      onClick={() => moveSection(index, 1)}
                    >
                      Down
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="rose"
                      disabled={busy !== null || sections.length <= 1}
                      onClick={() => removeSection(index)}
                    >
                      Remove
                    </Button>
                  </div>
                ) : null}
              </div>
              <label className="block text-sm text-text-muted">
                Heading
                <input
                  disabled={!isDraft}
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
                  value={section.heading}
                  onChange={(e) =>
                    updateSection(index, "heading", e.target.value)
                  }
                />
              </label>
              <label className="mt-3 block text-sm text-text-muted">
                Body
                <textarea
                  disabled={!isDraft}
                  rows={5}
                  className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
                  value={section.body}
                  onChange={(e) => updateSection(index, "body", e.target.value)}
                />
              </label>
            </div>
          ))}
        </div>

        <label className="block text-sm text-text-muted">
          Footer note (on the PDF)
          <textarea
            disabled={!isDraft}
            rows={2}
            className="mt-1 w-full rounded-xl border border-border-subtle bg-bg-secondary px-3 py-2 text-text-primary disabled:opacity-60"
            value={footerNote}
            onChange={(e) => setFooterNote(e.target.value)}
          />
        </label>

        {isDraft ? (
          <Button
            type="button"
            size="sm"
            disabled={busy !== null}
            onClick={() => void saveDraft()}
          >
            {busy === "save" ? "Saving…" : "Save draft"}
          </Button>
        ) : (
          <p className="text-sm text-text-muted">
            Approved or sent documents are locked. Void and create a new draft
            to change wording.
          </p>
        )}
      </GlassPanel>

      {canUpload ? (
        <GlassPanel className="space-y-3 p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-text-muted">
            Signed copy
          </p>
          <p className="text-sm text-text-muted">
            When the client returns the signed PDF, upload it here.
          </p>
          <input
            type="file"
            accept="application/pdf"
            disabled={busy !== null}
            onChange={(e) => void uploadSigned(e.target.files?.[0] ?? null)}
          />
          {signedPdfKey ? (
            <Button
              href={`/api/admin/agreements/${agreement.id}/signed`}
              size="sm"
              variant="outline"
            >
              Download signed PDF
            </Button>
          ) : null}
        </GlassPanel>
      ) : null}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUp,
  Bot,
  Check,
  CheckCircle2,
  Circle,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  confirmConsultation,
  fetchResearchGate,
  getConsultation,
  replyConsultation,
  startConsultation,
  type PublicReportLink,
  type ConsultationMessage,
  type ConsultationQuestion,
} from "@/lib/consultation/client";
import { cn } from "@/lib/utils";

type Session = { analysisId: string; guestAccessToken: string };

export function AgentConsultation({
  restoredSession,
  onSession,
  onConfirmed,
  onAbandon,
  accountEmail = null,
  returnPath = "/analyze",
  paymentReceived = false,
  planPending = false,
}: {
  restoredSession?: Session | null;
  onSession: (session: Session) => void;
  onConfirmed: (session: Session, companyLabel: string) => void;
  onAbandon?: () => void;
  accountEmail?: string | null;
  returnPath?: string;
  paymentReceived?: boolean;
  /** The customer just paid for a plan and we are waiting for Stripe to confirm it. */
  planPending?: boolean;
}) {
  const [session, setSession] = useState<Session | null>(
    restoredSession ?? null,
  );
  const [messages, setMessages] = useState<ConsultationMessage[]>([]);
  const [companyName, setCompanyName] = useState("");
  const [links, setLinks] = useState("");
  const [additionalInfo, setAdditionalInfo] = useState("");
  const [answer, setAnswer] = useState("");
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [waiting, setWaiting] = useState(Boolean(restoredSession));
  const [error, setError] = useState<string | null>(null);
  const [gate, setGate] = useState<"email" | "pay" | "paid" | null>(
    paymentReceived ? "paid" : null,
  );
  const [billingEmail, setBillingEmail] = useState("");
  const [publicReport, setPublicReport] = useState<PublicReportLink | null>(null);
  const [gateInfo, setGateInfo] = useState<{
    plansOpen: boolean;
    planSignIn: boolean;
    creditSource: "plan" | "payment" | null;
  }>({ plansOpen: false, planSignIn: false, creditSource: null });
  const [openedPlans, setOpenedPlans] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const awaitingAfterAssistantIdRef = useRef<string | null>(null);
  const sendingRef = useRef(false);
  const abandonedRef = useRef(false);

  const latestQuestionTurn = useMemo(() => {
    const message = [...messages]
      .reverse()
      .find((message) => message.role === "assistant" && message.inputJson);
    return message
      ? {
          id: message.id,
          question: message.inputJson as ConsultationQuestion,
        }
      : undefined;
  }, [messages]);
  const latestQuestion = latestQuestionTurn?.question;

  useEffect(() => {
    if (!restoredSession || abandonedRef.current) return;
    setSession((current) =>
      current?.analysisId === restoredSession.analysisId ? current : restoredSession,
    );
  }, [restoredSession]);

  useEffect(() => {
    if (!session || messages.length > 0) return;
    setWaiting(true);
  }, [session, messages.length]);

  useEffect(() => {
    if (!session || waiting || !latestQuestion?.complete) return;
    let cancelled = false;
    void fetchResearchGate({
      analysisId: session.analysisId,
      guestAccessToken: session.guestAccessToken,
    })
      .then((result) => {
        if (cancelled) return;
        setPublicReport(result.existingPublicReport);
        setGateInfo({
          plansOpen: result.plansOpen,
          planSignIn: result.planSignIn,
          creditSource: result.creditSource,
        });
        if (paymentReceived || result.status === "paid") {
          setGate("paid");
          return;
        }
        if (result.status === "payment_required") {
          setGate("pay");
          return;
        }
        if (result.status === "email_required" && !accountEmail) {
          setGate("email");
          return;
        }
        setGate(null);
      })
      .catch(() => {
        if (!cancelled && paymentReceived) setGate("paid");
      });
    return () => {
      cancelled = true;
    };
  }, [session, waiting, latestQuestion?.complete, accountEmail, paymentReceived]);

  // The pay screen can be waiting while the customer buys a plan in another tab,
  // or while Stripe confirms a plan they just paid for. Check again so the
  // screen moves on by itself.
  useEffect(() => {
    if (!session || gate !== "pay" || waiting) return;
    let cancelled = false;
    const recheck = () => {
      if (document.visibilityState === "hidden") return;
      void fetchResearchGate({
        analysisId: session.analysisId,
        guestAccessToken: session.guestAccessToken,
      })
        .then((result) => {
          if (cancelled) return;
          setGateInfo({
            plansOpen: result.plansOpen,
            planSignIn: result.planSignIn,
            creditSource: result.creditSource,
          });
          if (result.status === "paid") setGate("paid");
        })
        .catch(() => undefined);
    };
    window.addEventListener("focus", recheck);
    document.addEventListener("visibilitychange", recheck);
    const timer =
      planPending || openedPlans ? window.setInterval(recheck, 4000) : null;
    return () => {
      cancelled = true;
      window.removeEventListener("focus", recheck);
      document.removeEventListener("visibilitychange", recheck);
      if (timer) window.clearInterval(timer);
    };
  }, [session, gate, waiting, planPending, openedPlans]);

  useEffect(() => {
    if (!session || !waiting) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const data = await getConsultation(
          session.analysisId,
          session.guestAccessToken,
        );
        if (cancelled) return;
        const latestAssistant = [...data.messages]
          .reverse()
          .find((message) => message.role === "assistant" && message.inputJson);
        const previousAssistantId = awaitingAfterAssistantIdRef.current;
        const hasNewAssistant =
          latestAssistant &&
          (!previousAssistantId || latestAssistant.id !== previousAssistantId);
        if (hasNewAssistant) {
          setMessages(data.messages);
          setSelectedOptions([]);
          awaitingAfterAssistantIdRef.current = null;
          sendingRef.current = false;
          setWaiting(false);
          return;
        }
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "Connection lost";
        if (message === "Consultation not found" || message === "Forbidden") {
          abandonedRef.current = true;
          setWaiting(false);
          setSession(null);
          setMessages([]);
          setError(null);
          onAbandon?.();
          return;
        }
        sendingRef.current = false;
        awaitingAfterAssistantIdRef.current = null;
        setWaiting(false);
        setError(message);
        return;
      }
      if (!cancelled) window.setTimeout(poll, 1200);
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, [session, waiting]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages, waiting]);

  const begin = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setWaiting(true);
    try {
      const next = await startConsultation({
        companyName,
        links,
        additionalInfo: additionalInfo.trim() || undefined,
      });
      setSession(next);
      onSession(next);
      setMessages([
        {
          id: "opening",
          role: "assistant",
          content:
            "I’ll research your business first, then ask only what matters before building your plan.",
          inputJson: null,
          createdAt: new Date().toISOString(),
        },
        {
          id: "initial",
          role: "user",
          content: [
            `${companyName} — ${links}`,
            additionalInfo.trim() ? `Additional context: ${additionalInfo.trim()}` : null,
          ]
            .filter(Boolean)
            .join("\n"),
          inputJson: null,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setWaiting(false);
      setError(err instanceof Error ? err.message : "Could not start");
    }
  };

  const send = async (value = answer) => {
    if (
      !session ||
      !latestQuestion ||
      !latestQuestionTurn ||
      !value.trim() ||
      sendingRef.current
    ) {
      return;
    }
    sendingRef.current = true;
    awaitingAfterAssistantIdRef.current = latestQuestionTurn.id;
    const content = value.trim();
    setAnswer("");
    setMessages((current) => [
      ...current,
      {
        id: `local-${Date.now()}`,
        role: "user",
        content,
        inputJson: { field: latestQuestion.field, value: content },
        createdAt: new Date().toISOString(),
      },
    ]);
    setWaiting(true);
    try {
      await replyConsultation({
        analysisId: session.analysisId,
        guestAccessToken: session.guestAccessToken,
        field: latestQuestion.field,
        value: content,
      });
    } catch (err) {
      sendingRef.current = false;
      awaitingAfterAssistantIdRef.current = null;
      setWaiting(false);
      setError(err instanceof Error ? err.message : "Could not send answer");
    }
  };

  const confirm = async (withEmail?: string) => {
    if (!session) return;
    setError(null);
    setWaiting(true);
    try {
      const result = await confirmConsultation({
        analysisId: session.analysisId,
        guestAccessToken: session.guestAccessToken,
        email: withEmail,
      });
      if (result.status === "email_required") {
        setGate("email");
        setWaiting(false);
        return;
      }
      if (result.status === "payment_required") {
        setGateInfo((current) => ({
          ...current,
          plansOpen: result.plansOpen,
          planSignIn: result.planSignIn,
        }));
        setGate("pay");
        setWaiting(false);
        return;
      }
      if (result.status === "cached") {
        setGate(null);
        setWaiting(false);
        setError(result.message);
        return;
      }
      setGate(null);
      onConfirmed(session, companyName || "Your business");
    } catch (err) {
      setWaiting(false);
      setError(err instanceof Error ? err.message : "Could not start research");
    }
  };

  const pay = async () => {
    if (!session) return;
    setError(null);
    setWaiting(true);
    try {
      const response = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          analysisId: session.analysisId,
          guestAccessToken: session.guestAccessToken,
          returnPath,
        }),
      });
      const body = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !body.url) {
        throw new Error(body.error ?? "Could not open checkout");
      }
      window.location.href = body.url;
    } catch (err) {
      setWaiting(false);
      setError(err instanceof Error ? err.message : "Could not open checkout");
    }
  };

  if (!session) {
    return (
      <form onSubmit={begin} className="mx-auto max-w-2xl space-y-5">
        <AgentBubble>
          <p className="text-base leading-relaxed text-text-primary">
            Tell me the business name and where I can find it online. I’ll
            research it first, ask only what matters, then start the deeper
            research.
          </p>
        </AgentBubble>
        <div className="rounded-2xl border border-border-subtle bg-bg-secondary/50 p-4">
          <label className="text-sm font-semibold text-text-muted">
            Business name
          </label>
          <input
            required
            value={companyName}
            onChange={(event) => setCompanyName(event.target.value)}
            placeholder="Acme"
            className="mt-2 h-11 w-full bg-transparent text-lg text-text-primary outline-none"
          />
          <div className="my-2 border-t border-border-subtle" />
          <label className="text-sm font-semibold text-text-muted">
            Website and/or social profiles
          </label>
          <textarea
            required
            rows={2}
            value={links}
            onChange={(event) => setLinks(event.target.value)}
            placeholder="acme.com, instagram.com/acme, tiktok.com/@acme"
            className="mt-2 min-h-11 w-full resize-none bg-transparent text-lg text-text-primary outline-none"
          />
          <p className="mt-1 text-sm text-text-muted">
            Separate multiple links with commas — a website and any social
            profiles you want reviewed.
          </p>
          <div className="my-2 border-t border-border-subtle" />
          <label className="text-sm font-semibold text-text-muted">
            More information{" "}
            <span className="font-normal text-text-muted/70">(optional)</span>
          </label>
          <textarea
            rows={2}
            value={additionalInfo}
            onChange={(event) => setAdditionalInfo(event.target.value)}
            placeholder="Anything specific you want us to know — a problem you're facing, a goal you have, or context that isn't obvious from your site."
            className="mt-2 min-h-10 w-full resize-none bg-transparent text-base text-text-primary outline-none placeholder:text-text-muted/60"
          />
          <div className="mt-3 flex justify-end">
            <button
              type="submit"
              disabled={waiting}
              aria-label="Start consultation"
              className="flex size-10 items-center justify-center rounded-xl bg-accent-lime text-bg-primary disabled:opacity-50"
            >
              {waiting ? (
                <Loader2 size={17} className="animate-spin" />
              ) : (
                <ArrowUp size={17} />
              )}
            </button>
          </div>
        </div>
        {error ? <p className="text-base text-accent-rose">{error}</p> : null}
      </form>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="space-y-4" aria-live="polite">
        {messages.map((message) => (
          <motion.div
            key={message.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "flex",
              message.role === "user" ? "justify-end" : "justify-start",
            )}
          >
            {message.role === "user" ? (
              <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-cyan/12 px-4 py-3 text-base leading-relaxed text-text-primary">
                {message.content}
              </div>
            ) : (
              <AgentBubble>{message.content}</AgentBubble>
            )}
          </motion.div>
        ))}
        {waiting && !error ? (
          <div className="flex items-center gap-2 px-3 py-2 text-base text-text-muted">
            <Loader2 size={14} className="animate-spin text-brand-cyan" />
            {latestQuestionTurn
              ? "Reviewing your answer…"
              : "Reading your website and social profiles…"}
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      {!waiting && latestQuestion?.complete ? (
        <div className="mt-5 rounded-2xl border border-brand/25 bg-brand/5 p-4">
          <div className="flex items-start gap-3">
            <Check className="mt-0.5 size-5 text-brand" />
            <div className="flex-1">
              <p className="text-lg font-medium text-text-primary">Brief ready</p>
              <p className="mt-1 text-base text-text-muted">
                {gate === "paid"
                  ? gateInfo.creditSource === "plan"
                    ? "This analysis uses one blueprint from your plan. Your answers are saved. Start the research now."
                    : "Payment received. Your answers are saved. Start the research now."
                  : gate === "pay"
                    ? planPending
                      ? "Your plan is being set up. This takes a moment, and the research can start as soon as it is ready."
                      : "Your questions are done. This research starts after payment. Pay once for this analysis, or choose a plan."
                    : "I’ll now verify the evidence, compare the market, and build your action plan."}
              </p>
              {publicReport ? (
                <p className="mt-3 text-sm text-text-muted">
                  This website was analyzed on{" "}
                  {new Date(publicReport.completedAt).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                  .{" "}
                  <a
                    href={publicReport.href}
                    className="font-medium text-brand-cyan"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open the public report
                  </a>
                  . You can still run your own research below.
                </p>
              ) : null}
              {gate === "email" && !accountEmail ? (
                <form
                  className="mt-4 flex flex-col gap-3 sm:flex-row"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void confirm(billingEmail);
                  }}
                >
                  <input
                    type="email"
                    required
                    value={billingEmail}
                    onChange={(event) => setBillingEmail(event.target.value)}
                    placeholder="Email for this blueprint"
                    className="h-11 flex-1 rounded-xl border border-border-subtle bg-bg-primary px-3 text-base text-text-primary"
                  />
                  <Button type="submit">Continue</Button>
                </form>
              ) : gate === "pay" ? (
                <div className="mt-4 space-y-3">
                  {gateInfo.planSignIn ? (
                    <p className="rounded-xl border border-brand-cyan/30 bg-brand-cyan/10 p-3 text-sm text-text-primary">
                      You have a plan on this email.{" "}
                      <a
                        href={`/login?callbackUrl=${encodeURIComponent(
                          `/dashboard/analyze?resume=${session.analysisId}`,
                        )}`}
                        className="font-medium text-brand-cyan"
                      >
                        Sign in to use it
                      </a>{" "}
                      for this analysis.
                    </p>
                  ) : null}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <Button type="button" onClick={() => void pay()}>
                      Pay $5 for this one analysis
                    </Button>
                    {gateInfo.plansOpen ? (
                      <a
                        href={`/pricing?analysisId=${encodeURIComponent(
                          session.analysisId,
                        )}&token=${encodeURIComponent(session.guestAccessToken)}#plans`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setOpenedPlans(true)}
                        className="inline-flex h-10 items-center justify-center rounded-xl border border-accent-cyan/40 px-5 text-sm font-medium text-accent-cyan transition-colors hover:bg-accent-cyan/10"
                      >
                        Or get a monthly or yearly plan
                      </a>
                    ) : null}
                  </div>
                  {gateInfo.plansOpen ? (
                    <p className="text-xs text-text-muted">
                      Plans open in a new tab. Your answers stay saved here. If you
                      close this page, start the analysis from your portal.
                    </p>
                  ) : null}
                </div>
              ) : (
                <Button type="button" className="mt-4" onClick={() => void confirm()}>
                  {gate === "paid" ? "Start analysis now" : "Start research"}{" "}
                  <Sparkles size={15} className="ml-2" />
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : !waiting && latestQuestion ? (
        <div className="sticky bottom-4 mt-5 rounded-2xl border border-border-subtle bg-bg-primary/95 p-3 shadow-2xl backdrop-blur-xl">
          {["choices", "single_choice", "multi_choice"].includes(
            latestQuestion.inputType,
          ) && latestQuestion.options?.length ? (
            <div className="mb-3 space-y-2">
              <p className="px-1 text-xs text-text-muted">
                {latestQuestion.inputType === "multi_choice"
                  ? "Select all that apply"
                  : "Select one option"}
              </p>
              {latestQuestion.options.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => {
                    if (latestQuestion.inputType === "multi_choice") {
                      setSelectedOptions((current) =>
                        current.includes(option)
                          ? current.filter((item) => item !== option)
                          : [...current, option],
                      );
                    } else {
                      setSelectedOptions([option]);
                      void send(option);
                    }
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left text-base transition-colors",
                    selectedOptions.includes(option)
                      ? "border-brand-cyan/50 bg-brand-cyan/10 text-text-primary"
                      : "border-border-subtle text-text-muted hover:border-brand-cyan/35 hover:text-text-primary",
                  )}
                >
                  {latestQuestion.inputType === "multi_choice" ? (
                    <span
                      className={cn(
                        "flex size-5 shrink-0 items-center justify-center rounded-md border",
                        selectedOptions.includes(option)
                          ? "border-brand-cyan bg-brand-cyan text-bg-primary"
                          : "border-border-subtle",
                      )}
                    >
                      {selectedOptions.includes(option) ? (
                        <Check size={13} strokeWidth={3} />
                      ) : null}
                    </span>
                  ) : selectedOptions.includes(option) ? (
                    <CheckCircle2 size={19} className="shrink-0 text-brand-cyan" />
                  ) : (
                    <Circle size={19} className="shrink-0 text-text-muted" />
                  )}
                  {option}
                </button>
              ))}
              {latestQuestion.inputType === "multi_choice" ? (
                <Button
                  type="button"
                  size="sm"
                  className="mt-2"
                  disabled={selectedOptions.length === 0}
                  onClick={() => void send(selectedOptions.join(", "))}
                >
                  Continue with {selectedOptions.length} selected
                </Button>
              ) : null}
            </div>
          ) : null}
          {!["choices", "single_choice", "multi_choice"].includes(
            latestQuestion.inputType,
          ) ? (
          <div className="flex items-end gap-2">
            <textarea
              rows={1}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              placeholder="Type your answer…"
              className="max-h-32 min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-base text-text-primary outline-none"
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={!answer.trim()}
              className="flex size-10 items-center justify-center rounded-xl bg-accent-lime text-bg-primary disabled:opacity-40"
            >
              <ArrowUp size={17} />
            </button>
          </div>
          ) : null}
        </div>
      ) : null}
      {error ? <p className="mt-3 text-base text-accent-rose">{error}</p> : null}
    </div>
  );
}

function AgentBubble({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex max-w-[92%] gap-3">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-brand-cyan/12 text-brand-cyan">
        <Bot size={16} />
      </span>
      <div className="rounded-2xl rounded-bl-md border border-border-subtle bg-bg-secondary/40 px-4 py-3 text-base leading-relaxed text-text-primary">
        {children}
      </div>
    </div>
  );
}

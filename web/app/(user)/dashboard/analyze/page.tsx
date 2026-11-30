import type { Metadata } from "next";
import { AnalyzePageView } from "@/components/analysis/analyze-page-view";
import { userOwnsAnalysis } from "@/lib/dashboard/analyses";
import { prisma } from "@/lib/prisma";
import { requireUserSession } from "@/lib/session";

export const metadata: Metadata = {
  title: "New analysis",
  description:
    "Start a new AI business analysis from your TechTivAI portal.",
  robots: { index: false, follow: false },
};

type PageProps = {
  searchParams: Promise<{ resume?: string }>;
};

/** Reopen an analysis that is waiting to start. Only its owner can do this. */
async function loadResumeSession(
  analysisId: string | undefined,
  userId: string,
  email: string,
): Promise<{ analysisId: string; guestAccessToken: string } | null> {
  if (!analysisId) return null;
  if (!(await userOwnsAnalysis(analysisId, userId, email))) return null;
  const row = await prisma.analysis.findUnique({
    where: { id: analysisId },
    select: { id: true, status: true, guestAccessToken: true },
  });
  if (!row?.guestAccessToken || row.status !== "QUEUED") return null;
  return { analysisId: row.id, guestAccessToken: row.guestAccessToken };
}

export default async function DashboardAnalyzePage({ searchParams }: PageProps) {
  const session = await requireUserSession();
  const query = await searchParams;
  const resumeSession = await loadResumeSession(
    query.resume,
    session.user.id,
    session.user.email,
  );
  return (
    <AnalyzePageView
      variant="dashboard"
      accountEmail={session.user.email}
      resumeSession={resumeSession}
    />
  );
}

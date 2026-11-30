import { NextResponse } from "next/server";
import { markAgreementSignedReceived } from "@/lib/agreements/agreements";
import {
  readSignedPdf,
  saveSignedPdf,
  signedPdfRelativeKey,
} from "@/lib/agreements/signed-storage";
import { requireAdminApi } from "@/lib/leads-api";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { id } = await context.params;
  const doc = await prisma.agreementDocument.findUnique({ where: { id } });
  if (!doc?.signedPdfKey) {
    return NextResponse.json({ error: "No signed copy on file" }, { status: 404 });
  }

  try {
    const bytes = await readSignedPdf(doc.signedPdfKey);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${doc.number}-signed.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("[admin/agreements/signed] read failed:", error);
    return NextResponse.json({ error: "Could not read signed file" }, { status: 500 });
  }
}

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { id } = await context.params;
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Upload a PDF file" }, { status: 400 });
  }
  if (file.type && file.type !== "application/pdf") {
    return NextResponse.json({ error: "File must be a PDF" }, { status: 400 });
  }
  if (file.size > 15 * 1024 * 1024) {
    return NextResponse.json({ error: "File is too large (max 15MB)" }, { status: 400 });
  }

  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const key = signedPdfRelativeKey(id, file.name || "signed.pdf");
    await saveSignedPdf(key, bytes);
    const doc = await markAgreementSignedReceived(id, key);
    return NextResponse.json({ agreement: doc });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

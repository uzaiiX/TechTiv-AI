import { NextResponse } from "next/server";
import { markFsdSignedReceived } from "@/lib/fsd/fsd";
import {
  saveSignedFsdPdf,
  signedFsdPdfRelativeKey,
} from "@/lib/fsd/signed-storage";
import { requireAdminApi } from "@/lib/leads-api";
import { prisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { id } = await context.params;
  const existing = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "file is required" }, { status: 400 });
  }
  if (file.type && file.type !== "application/pdf") {
    return NextResponse.json({ error: "Upload a PDF file" }, { status: 400 });
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.length < 100) {
    return NextResponse.json({ error: "File looks empty" }, { status: 400 });
  }

  const key = signedFsdPdfRelativeKey(id, file.name || "signed.pdf");
  await saveSignedFsdPdf(key, bytes);
  const doc = await markFsdSignedReceived(id, key);
  return NextResponse.json({ fsd: doc });
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireAdminApi();
  if ("error" in auth && auth.error) return auth.error;

  const { id } = await context.params;
  const doc = await prisma.fsdDocument.findUnique({ where: { id } });
  if (!doc?.signedPdfKey) {
    return NextResponse.json({ error: "No signed PDF filed" }, { status: 404 });
  }

  const { readSignedFsdPdf } = await import("@/lib/fsd/signed-storage");
  try {
    const bytes = await readSignedFsdPdf(doc.signedPdfKey);
    return new NextResponse(Uint8Array.from(bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${doc.number}-signed.pdf"`,
        "cache-control": "no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "Signed file missing" }, { status: 404 });
  }
}

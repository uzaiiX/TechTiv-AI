import { prisma } from "@/lib/prisma";

export type DocumentPrefix = "INV" | "PKG" | "NDA" | "AGR" | "FSD";

/** Allocate the next INV/PKG/NDA/AGR/FSD-YYYY-#### inside a transaction. */
export async function nextDocumentNumber(
  prefix: DocumentPrefix,
  year = new Date().getUTCFullYear(),
): Promise<string> {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.documentSequence.findUnique({
      where: { prefix_year: { prefix, year } },
    });

    if (!existing) {
      await tx.documentSequence.create({
        data: { prefix, year, nextNumber: 2 },
      });
      return `${prefix}-${year}-${String(1).padStart(4, "0")}`;
    }

    const n = existing.nextNumber;
    await tx.documentSequence.update({
      where: { id: existing.id },
      data: { nextNumber: n + 1 },
    });
    return `${prefix}-${year}-${String(n).padStart(4, "0")}`;
  });
}

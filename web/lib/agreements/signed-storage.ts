import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

function storageRoot(): string {
  const configured = process.env.AGREEMENT_SIGNED_STORAGE_DIR?.trim();
  if (configured) return resolve(configured);
  return resolve(process.cwd(), "storage", "signed-agreements");
}

export function signedPdfRelativeKey(
  documentId: string,
  filename = "signed.pdf",
): string {
  const safe = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  return `${documentId}/${safe}`;
}

export async function saveSignedPdf(
  key: string,
  bytes: Buffer,
): Promise<string> {
  const full = join(storageRoot(), key);
  await mkdir(dirname(full), { recursive: true });
  await writeFile(full, bytes);
  return key;
}

export async function readSignedPdf(key: string): Promise<Buffer> {
  const full = join(storageRoot(), key);
  const root = storageRoot();
  const resolved = resolve(full);
  if (!resolved.startsWith(root)) {
    throw new Error("Invalid storage key");
  }
  return readFile(resolved);
}

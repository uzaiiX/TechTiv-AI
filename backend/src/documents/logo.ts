import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

let cachedDataUrl: string | null = null;

function resolveIconPath(): string {
  const candidates = [
    join(process.cwd(), "assets", "tiv-icon.png"),
    join(
      dirname(fileURLToPath(import.meta.url)),
      "..",
      "..",
      "assets",
      "tiv-icon.png",
    ),
  ];
  for (const path of candidates) {
    try {
      readFileSync(path);
      return path;
    } catch {
      // try next
    }
  }
  throw new Error("TechTivAI icon not found at backend/assets/tiv-icon.png");
}

/** Transparent icon mark for dark covers and print headers. */
export function logoDataUrl(): string {
  if (cachedDataUrl) return cachedDataUrl;
  const bytes = readFileSync(resolveIconPath());
  cachedDataUrl = `data:image/png;base64,${bytes.toString("base64")}`;
  return cachedDataUrl;
}

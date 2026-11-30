import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { ZodError } from "zod";
import { probeChromium } from "./documents/browser.js";
import { renderDocumentPdf } from "./documents/render.js";

export type WorkerHealthState = {
  status: "starting" | "ready" | "error";
  startedAt: string;
  error?: string;
};

function isWakeAuthorized(
  authorization: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret) return true;
  return authorization === `Bearer ${secret}`;
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw.trim()) return null;
  return JSON.parse(raw) as unknown;
}

function sendJson(
  response: ServerResponse,
  status: number,
  body: Record<string, unknown>,
): void {
  response.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

export function startHealthServer(state: WorkerHealthState): Server {
  const port = Number(process.env.PORT ?? 8080);
  const wakeSecret = process.env.WORKER_WAKE_SECRET?.trim();

  const server = createServer((request, response) => {
    void handleRequest(request, response, state, wakeSecret);
  });

  server.listen(port, "0.0.0.0", () => {
    console.log(`[worker] Health server listening on 0.0.0.0:${port}`);
  });

  return server;
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  state: WorkerHealthState,
  wakeSecret: string | undefined,
): Promise<void> {
  const url = new URL(request.url ?? "/", "http://worker.local");

  try {
    if (request.method === "GET" && url.pathname === "/health") {
      const healthy = state.status === "ready";
      sendJson(response, healthy ? 200 : 503, {
        service: "techtivai-worker",
        ...state,
        uptimeSeconds: Math.round(process.uptime()),
        note: "This checks Redis/DB readiness only. Use GET /health/pdf to verify Chromium.",
      });
      return;
    }

    // Verifies Playwright Chromium can launch (Render build must install browsers).
    if (request.method === "GET" && url.pathname === "/health/pdf") {
      if (state.status !== "ready") {
        sendJson(response, 503, {
          service: "techtivai-worker",
          chromium: "skipped",
          workerStatus: state.status,
          error: "Worker is not ready yet",
        });
        return;
      }

      const probe = await probeChromium();
      sendJson(response, probe.ok ? 200 : 503, {
        service: "techtivai-worker",
        chromium: probe.ok ? "ok" : "failed",
        executablePath: probe.executablePath,
        error: probe.error ?? null,
        hint: probe.ok
          ? null
          : "On Render free tier, deploy this worker as a Docker service using backend/Dockerfile (Playwright image). Native builds cannot run playwright install --with-deps (no root).",
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/wake") {
      if (!isWakeAuthorized(request.headers.authorization, wakeSecret)) {
        sendJson(response, 401, { error: "Unauthorized" });
        return;
      }

      sendJson(response, 202, {
        accepted: true,
        workerStatus: state.status,
      });
      return;
    }

    if (request.method === "POST" && url.pathname === "/render-pdf") {
      if (!isWakeAuthorized(request.headers.authorization, wakeSecret)) {
        sendJson(response, 401, { error: "Unauthorized" });
        return;
      }

      if (state.status !== "ready") {
        sendJson(response, 503, {
          error: "Worker is not ready to render PDFs yet",
          workerStatus: state.status,
        });
        return;
      }

      const body = await readJsonBody(request);
      const { bytes, filename } = await renderDocumentPdf(body);

      response.writeHead(200, {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="${filename}"`,
        "content-length": bytes.length,
        "cache-control": "private, no-store",
      });
      response.end(bytes);
      return;
    }

    sendJson(response, 404, { error: "Not found" });
  } catch (error) {
    if (error instanceof ZodError) {
      sendJson(response, 400, {
        error: "Invalid render request",
        details: error.flatten(),
      });
      return;
    }

    if (error instanceof SyntaxError) {
      sendJson(response, 400, { error: "Invalid JSON body" });
      return;
    }

    console.error("[worker] /render-pdf failed:", error);
    sendJson(response, 500, {
      error: error instanceof Error ? error.message : "Failed to render PDF",
    });
  }
}

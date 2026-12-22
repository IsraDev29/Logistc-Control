/// <reference path="./cloudflare.d.ts" />
import express from "express";
import { httpServerHandler } from "cloudflare:node";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicAppScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { applySecurityHeaders } from "./securityHeaders";
import { createRequestDbScope } from "../db";

const app = express();
applySecurityHeaders(app);

// tRPC reads its request body through the Node HTTP adapter.
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.get("/api/platform/config.js", (_req, res) => {
  res.set("Cache-Control", "no-store").type("application/javascript").send(publicAppScript());
});
// Keep Prisma/Neon WebSocket pools isolated per request in Cloudflare Workers
// to prevent cross-request I/O exceptions (Error 1101).
app.use("/api/trpc", (_req, res, next) => {
  const scope = createRequestDbScope();
  let disposed = false;
  const cleanup = () => {
    if (disposed) return;
    disposed = true;
    void scope.dispose();
  };
  res.once("finish", cleanup);
  res.once("close", cleanup);
  scope.run(() => {
    next();
  });
});
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
    onError({ path, error }) {
      console.error(`[tRPC] Error in ${path ?? "unknown"}:`, error);
    },
  })
);
app.use(
  "/api",
  (err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("[Worker API Error]", err);
    if (res.headersSent) return;
    res.status(500).json({ error: "Error interno del servidor." });
  }
);

// Cloudflare's Node HTTP bridge adapts this Express listener to Worker requests.
app.listen(3000);

export default httpServerHandler({ port: 3000 });

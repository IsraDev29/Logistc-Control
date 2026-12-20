/// <reference path="./cloudflare.d.ts" />
import express from "express";
import { httpServerHandler } from "cloudflare:node";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicAppScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { applySecurityHeaders } from "./securityHeaders";

const app = express();
applySecurityHeaders(app);

// tRPC reads its request body through the Node HTTP adapter.
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.get("/api/platform/config.js", (_req, res) => {
  res.set("Cache-Control", "no-store").type("application/javascript").send(publicAppScript());
});
app.use(
  "/api/trpc",
  createExpressMiddleware({
    router: appRouter,
    createContext,
  })
);

// Cloudflare's Node HTTP bridge adapts this Express listener to Worker requests.
app.listen(3000);

export default httpServerHandler({ port: 3000 });

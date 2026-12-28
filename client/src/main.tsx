import { trpc } from "@/lib/trpc";
import { apiUrl } from "@/lib/api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpLink } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import "./index.css";

const queryClient = new QueryClient();

if (import.meta.env.DEV) {
  queryClient.getQueryCache().subscribe(event => {
    if (event.type === "updated" && event.action.type === "error") {
      const error = event.query.state.error;
      console.error("[API Query Error]", error);
    }
  });

  queryClient.getMutationCache().subscribe(event => {
    if (event.type === "updated" && event.action.type === "error") {
      const error = event.mutation.state.error;
      console.error("[API Mutation Error]", error);
    }
  });
}

const trpcClient = trpc.createClient({
  links: [
    // Send each query/mutation in its own request so Cloudflare Workers do not
    // hit per-request CPU limits (503 / Error 1102) from large tRPC batches.
    httpLink({
      url: apiUrl("/api/trpc"),
      transformer: superjson,
      async fetch(input, init) {
        const response = await globalThis.fetch(input, {
          ...(init ?? {}),
          credentials: "include",
        });
        const contentType = response.headers.get("content-type") ?? "";
        if (
          !contentType.includes("application/json") &&
          !contentType.includes("text/event-stream")
        ) {
          const raw = (await response.text()).replace(/\s+/g, " ").trim().slice(0, 140);
          throw new Error(
            `El servidor respondió con un formato inesperado (HTTP ${response.status})${raw ? `: ${raw}` : ""}`
          );
        }
        return response;
      },
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={trpcClient} queryClient={queryClient}>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </trpc.Provider>
);

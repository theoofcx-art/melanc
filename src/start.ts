import { createStart, createCsrfMiddleware, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    console.error(error);
    return new Response(renderErrorPage(), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

// Start installs this automatically when src/start.ts is absent; defining the
// file opts out, so re-add it explicitly to keep server functions protected
// from cross-site requests.
const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

const maintenanceMiddleware = createMiddleware().server(async ({ next, request, pathname, handlerType }) => {
  // The scheduled cleanup retains its own signature verification and must stay
  // reachable; maintenance does not disable trusted infrastructure callbacks.
  if (pathname === "/api/public/jobs/cleanup") return next();
  if (handlerType === "serverFn" || pathname.startsWith("/api/")) {
    const { maintenanceRequestFailure } = await import("@/lib/maintenance.server");
    const failure = await maintenanceRequestFailure(request);
    if (failure) return failure;
  }
  return next();
});

export const startInstance = createStart(() => ({
  functionMiddleware: [attachSupabaseAuth],
  requestMiddleware: [errorMiddleware, csrfMiddleware, maintenanceMiddleware],
}));

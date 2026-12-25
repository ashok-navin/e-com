/**
 * Next.js instrumentation: every unhandled server error (route handlers, server components, server
 * actions, middleware) is logged as one structured line, and optionally forwarded to an error
 * tracker. The tracker is the client's choice (Sentry, Better Stack, …); until one is set up,
 * ERROR_REPORT_WEBHOOK can point at any endpoint that accepts a JSON POST.
 */
export async function register() {
  // Nothing to initialise yet. An error-tracking SDK would be initialised here.
}

type RequestInfo = { path: string; method: string; headers: Record<string, string | string[] | undefined> };
type ErrorContext = { routerKind: string; routePath: string; routeType: string };

export async function onRequestError(err: unknown, request: RequestInfo, context: ErrorContext) {
  if (process.env.NEXT_RUNTIME === "edge") {
    // The edge runtime has no process.stdout; console is the only sink there.
    console.error(JSON.stringify({ ts: new Date().toISOString(), level: "error", event: "request.unhandled_error", path: request.path.split("?")[0] }));
    return;
  }
  const { log, scrubText } = await import("./lib/logger");
  const fields = {
    method: request.method,
    // Query strings can carry tokens (order links, password resets): log the path only
    path: request.path.split("?")[0],
    route: context.routePath,
    routeType: context.routeType,
    routerKind: context.routerKind,
  };
  log.error("request.unhandled_error", err, fields);

  const webhook = process.env.ERROR_REPORT_WEBHOOK?.trim();
  if (webhook?.startsWith("https://")) {
    const e = err instanceof Error ? err : new Error(String(err));
    await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...fields, error: scrubText(e.message), name: e.name, ts: new Date().toISOString(), app: "dr-beppys" }),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {
      // The error itself is already logged above; a down tracker must not cause more failures
    });
  }
}

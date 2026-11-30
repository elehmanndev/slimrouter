export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startTokenRefresher } = await import("./server/token-refresher");
  startTokenRefresher();
  const { logEvent, pruneEvents } = await import("./server/events");
  const { VERSION } = await import("./server/version");
  pruneEvents();
  logEvent("info", "server", `slimrouter ${VERSION} started`);
}

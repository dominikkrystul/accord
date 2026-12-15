import { useEffect, useSyncExternalStore, type MouseEvent } from "react";

type Page = "overview" | "activity" | "agreements" | "details" | "create" | "verify";

export const mode =
  new URLSearchParams(location.search).get("mode") ?? (import.meta.env.DEV ? "simulation" : "live");

export function link(view: Page, id?: bigint, fields: Record<string, string> = {}) {
  const params = new URLSearchParams();
  if (!import.meta.env.DEV || mode !== "simulation") params.set("mode", mode);
  if (view !== "overview") params.set("view", view);
  if (id) params.set("id", String(id));
  for (const [name, value] of Object.entries(fields)) if (value) params.set(name, value);
  return "?" + params.toString();
}

function subscribe(update: () => void) {
  window.addEventListener("popstate", update);
  return () => window.removeEventListener("popstate", update);
}
export function useRoute() {
  const search = useSyncExternalStore(subscribe, () => location.search);
  const query = new URLSearchParams(search);
  const view = query.get("view") || "overview";
  const id = query.get("id");
  useEffect(() => {
    const titles: Record<string, string> = {
      overview: "Overview",
      activity: "Activity",
      agreements: "Agreements",
      create: "New agreement",
      details: "Agreement",
      verify: "Verify document",
    };
    document.title = (titles[view] ?? "Page unavailable") + " · Accord";
  }, [view]);
  return { view, id, query };
}

export function navigate(to: string, replace = false) {
  if (replace) history.replaceState(null, "", to);
  else history.pushState(null, "", to);
  window.dispatchEvent(new PopStateEvent("popstate"));
  if (!replace) {
    window.scrollTo(0, 0);
    document.querySelector("main")?.focus({ preventScroll: true });
  }
}

export function followLink(e: MouseEvent) {
  const anchor = (e.target as Element).closest("a");
  const href = anchor?.getAttribute("href");
  if (
    !href?.startsWith("?") ||
    e.defaultPrevented ||
    e.button !== 0 ||
    e.metaKey ||
    e.ctrlKey ||
    e.shiftKey ||
    e.altKey
  )
    return;
  e.preventDefault();
  if (
    document.querySelector("form[data-dirty=true]") &&
    !window.confirm("Discard your unsaved agreement?")
  )
    return;
  navigate(href);
}

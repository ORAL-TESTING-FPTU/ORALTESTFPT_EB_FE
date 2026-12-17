const INTERNAL_ORIGIN = "https://oralbank.local";

/** Keep only same-origin app destinations and unwrap workspace redirects. */
export function normalizeInternalRedirectPath(value: string | null | undefined): string | null {
  let candidate = value?.trim() ?? "";

  for (let depth = 0; depth < 8; depth += 1) {
    if (!candidate.startsWith("/") || candidate.startsWith("//")) return null;

    let destination: URL;
    try {
      destination = new URL(candidate, INTERNAL_ORIGIN);
    } catch {
      return null;
    }

    if (destination.origin !== INTERNAL_ORIGIN) return null;
    if (["/", "/workspace"].includes(destination.pathname)) {
      candidate = destination.searchParams.get("next") ?? "";
      continue;
    }
    if (destination.pathname === "/login" || destination.pathname.startsWith("/api/")) return null;

    return `${destination.pathname}${destination.search}`;
  }

  return null;
}

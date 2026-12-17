import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { normalizeInternalRedirectPath } from "@/lib/internal-navigation";

// This alias must read the request query before redirecting to the workspace.
export const instant = false;

async function WorkspaceAliasRedirect({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactNode> {
  const values = await searchParams;
  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(values)) {
    if (key === "next") continue;
    if (Array.isArray(value)) {
      value.forEach((item) => query.append(key, item));
    } else if (value !== undefined) {
      query.set(key, value);
    }
  }

  const requestedPath = Array.isArray(values.next) ? values.next[0] : values.next;
  const next = normalizeInternalRedirectPath(requestedPath);
  if (next) query.set("next", next);

  redirect(query.size ? `/?${query.toString()}` : "/");
}

export default function WorkspaceAliasPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <Suspense fallback={<main className="workspace-route-loading">Đang chuyển trang...</main>}><WorkspaceAliasRedirect {...props} /></Suspense>;
}

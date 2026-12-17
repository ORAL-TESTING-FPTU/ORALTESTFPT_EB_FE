import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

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
    if (Array.isArray(value)) {
      value.forEach((item) => query.append(key, item));
    } else if (value !== undefined) {
      query.set(key, value);
    }
  }

  redirect(query.size ? `/?${query.toString()}` : "/");
}

export default function WorkspaceAliasPage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <Suspense fallback={<main className="workspace-route-loading">Đang chuyển trang...</main>}><WorkspaceAliasRedirect {...props} /></Suspense>;
}

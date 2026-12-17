import { redirect } from "next/navigation";

// This alias must read the request query before redirecting to the workspace.
export const instant = false;

export default async function WorkspaceAliasPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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

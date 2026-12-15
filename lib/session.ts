import { apiFetch } from "@/lib/api";

export type SessionAccount = {
  id: number;
  email: string;
  fullName: string;
  role: "ADMIN" | "MANAGER" | "LECTURER";
};

function normalizeSessionAccount(value: unknown): SessionAccount {
  if (!value || typeof value !== "object") throw new Error("Thông tin phiên đăng nhập không hợp lệ.");
  const account = value as Record<string, unknown>;
  const email = typeof account.email === "string" ? account.email : "";
  const fullName = [account.fullName, account.full_name, account.name, email]
    .find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0)?.trim();
  const role = account.role;
  const id = Number(account.id);
  if (!Number.isFinite(id) || !email || !fullName || (role !== "ADMIN" && role !== "MANAGER" && role !== "LECTURER")) {
    throw new Error("Backend trả về thông tin tài khoản không đầy đủ.");
  }
  return { id, email, fullName, role };
}

let cachedAccount: SessionAccount | null = null;
let accountRequest: Promise<SessionAccount> | null = null;
let generation = 0;
let listenerRegistered = false;

function registerUnauthorizedListener() {
  if (typeof window === "undefined" || listenerRegistered) return;
  window.addEventListener("oralbank:unauthorized", clearSessionAccount);
  listenerRegistered = true;
}

export function getCachedSessionAccount() {
  return cachedAccount;
}

export function getSessionAccount() {
  registerUnauthorizedListener();
  if (cachedAccount) return Promise.resolve(cachedAccount);
  if (accountRequest) return accountRequest;

  const requestGeneration = generation;
  const request = apiFetch<unknown>("/api/session/me")
    .then((value) => {
      const account = normalizeSessionAccount(value);
      if (generation === requestGeneration) cachedAccount = account;
      return account;
    })
    .finally(() => {
      if (accountRequest === request) accountRequest = null;
    });
  accountRequest = request;
  return request;
}

export function clearSessionAccount() {
  generation += 1;
  cachedAccount = null;
  accountRequest = null;
}

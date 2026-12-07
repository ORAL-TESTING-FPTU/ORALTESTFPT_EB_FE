import { apiFetch } from "@/lib/api";

export type SessionAccount = {
  id: number;
  email: string;
  fullName: string;
  role: "ADMIN" | "MANAGER";
};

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
  const request = apiFetch<SessionAccount>("/api/session/me")
    .then((account) => {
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

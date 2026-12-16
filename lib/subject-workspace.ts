"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import type { Subject, SubjectCategory } from "@/lib/subjects";

export const SUBJECT_WORKSPACE_COOKIE = "oralbank_subject";
const SUBJECT_CHANGE_EVENT = "oralbank:subject-change";
let cachedSubjects: Subject[] | null = null;
let cachedCategories: SubjectCategory[] | null = null;
let subjectRequest: Promise<Subject[]> | null = null;
let requestGeneration = 0;

export function readSubjectWorkspaceCookie(): string | null {
  if (typeof document === "undefined") return null;
  const row = document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${SUBJECT_WORKSPACE_COOKIE}=`));
  return row ? decodeURIComponent(row.slice(SUBJECT_WORKSPACE_COOKIE.length + 1)) : null;
}

export function setSubjectWorkspaceCookie(id: number | string) {
  if (typeof document === "undefined") return;
  document.cookie = `${SUBJECT_WORKSPACE_COOKIE}=${encodeURIComponent(String(id))}; Path=/; SameSite=Lax; Max-Age=31536000`;
  window.dispatchEvent(new CustomEvent(SUBJECT_CHANGE_EVENT, { detail: { id: String(id) } }));
}

export function clearSubjectWorkspaceCookie() {
  if (typeof document === "undefined") return;
  document.cookie = `${SUBJECT_WORKSPACE_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0`;
  window.dispatchEvent(new CustomEvent(SUBJECT_CHANGE_EVENT, { detail: { id: null } }));
}

export function getActiveSubjects(force = false): Promise<Subject[]> {
  if (!force && cachedSubjects) return Promise.resolve(cachedSubjects);
  if (!force && subjectRequest) return subjectRequest;
  const generation = requestGeneration;
  const request = apiFetch<Subject[]>("/api/v1/subjects").then((subjects) => {
    const active = subjects.filter((subject) => subject.isActive);
    if (requestGeneration === generation) cachedSubjects = active;
    return active;
  }).finally(() => { if (subjectRequest === request) subjectRequest = null; });
  subjectRequest = request;
  return request;
}

export async function getSubjectCategories(includeInactive = false): Promise<SubjectCategory[]> {
  if (!includeInactive && cachedCategories) return cachedCategories;
  const query = includeInactive ? "?includeInactive=true" : "";
  const categories = await apiFetch<SubjectCategory[]>(`/api/v1/subject-categories${query}`);
  if (!includeInactive) cachedCategories = categories;
  return categories;
}

export function invalidateSubjectCache() {
  requestGeneration += 1;
  cachedSubjects = null;
  subjectRequest = null;
  window.dispatchEvent(new CustomEvent(SUBJECT_CHANGE_EVENT, { detail: { refreshSubjects: true } }));
}

export function invalidateSubjectCategoryCache() {
  cachedCategories = null;
  invalidateSubjectCache();
}

export function useSubjectWorkspace() {
  const router = useRouter();
  const [subjects, setSubjects] = useState<Subject[]>(() => cachedSubjects ?? []);
  const [current, setCurrent] = useState<Subject | null>(null);
  const [loading, setLoading] = useState(() => cachedSubjects === null);

  const refresh = useCallback(async (force = false) => {
    setLoading(true);
    try {
      const active = await getActiveSubjects(force);
      setSubjects(active);
      const cookieId = readSubjectWorkspaceCookie();
      const selected = active.find((subject) => String(subject.id) === cookieId) ?? null;
      setCurrent(selected);
      if (cookieId && !selected) {
        clearSubjectWorkspaceCookie();
        router.replace("/workspace");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void refresh().catch(() => setLoading(false)); }, 0);
    const onChange = (event: Event) => {
      const refreshSubjects = (event as CustomEvent<{ refreshSubjects?: boolean }>).detail?.refreshSubjects === true;
      void refresh(refreshSubjects).catch(() => setLoading(false));
    };
    window.addEventListener(SUBJECT_CHANGE_EVENT, onChange);
    return () => { window.clearTimeout(timer); window.removeEventListener(SUBJECT_CHANGE_EVENT, onChange); };
  }, [refresh]);

  const switchSubject = useCallback((id: number | string) => {
    const selected = subjects.find((subject) => String(subject.id) === String(id));
    if (!selected) return false;
    setSubjectWorkspaceCookie(selected.id);
    setCurrent(selected);
    return true;
  }, [subjects]);

  return { subjects, current, loading, switchSubject, refresh };
}

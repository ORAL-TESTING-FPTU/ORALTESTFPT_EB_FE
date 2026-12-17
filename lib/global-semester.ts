"use client";

import { useCallback, useSyncExternalStore } from "react";

const STORAGE_KEY = "oralbank.globalSemesterId";
const CHANGE_EVENT = "oralbank:global-semester-change";

function getSnapshot() {
  try { return typeof window === "undefined" ? null : window.localStorage.getItem(STORAGE_KEY); }
  catch { return null; }
}

function subscribe(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

export function useGlobalSemesterSelection() {
  const selectedSemesterId = useSyncExternalStore(subscribe, getSnapshot, () => null);
  const setSelectedSemesterId = useCallback((semesterId: string) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, semesterId);
      window.dispatchEvent(new Event(CHANGE_EVENT));
    } catch { /* Keep the in-memory page usable when storage is unavailable. */ }
  }, []);
  return [selectedSemesterId, setSelectedSemesterId] as const;
}

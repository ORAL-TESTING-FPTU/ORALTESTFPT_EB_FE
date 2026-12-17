"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

const noop = () => () => {};

/**
 * Renders dialogs and drawers directly under <body>. The page content area has an enter animation, which makes it the
 * containing block of `position: fixed` children, so a tall dialog would be clipped to that area instead of the viewport.
 */
export default function Portal({ children, inline = false }: { children: ReactNode; inline?: boolean }) {
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  if (inline) return <>{children}</>;
  return mounted ? createPortal(children, document.body) : null;
}

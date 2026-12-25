"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "./ConfirmDialog";

/**
 * Warns before leaving a form with unsaved changes:
 *  - browser reload / tab close / typed URL → native "beforeunload" prompt
 *  - in-app links (incl. the admin sidebar) → in-page confirmation dialog
 *  - browser Back button → in-page confirmation dialog (a guard history entry absorbs the first Back)
 * Returns the dialog element to render and `allowNavigation()` to call right before an intentional
 * navigation after a successful save.
 */
export function useUnsavedChangesGuard(dirty: boolean) {
  const router = useRouter();
  const [pending, setPending] = useState<{ type: "href"; href: string } | { type: "back" } | null>(null);
  const dirtyRef = useRef(dirty);
  const bypassRef = useRef(false);
  const guardPushedRef = useRef(false);

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  // Reload / close tab
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current || bypassRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  // In-app links: intercept in the capture phase, before Next's <Link> handler runs
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!dirtyRef.current || bypassRef.current) return;
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page / hash
      e.preventDefault();
      e.stopPropagation();
      setPending({ type: "href", href: url.pathname + url.search + url.hash });
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  // Back button: push one guard entry while dirty so the first Back stays on the page
  useEffect(() => {
    if (dirty && !guardPushedRef.current) {
      window.history.pushState(window.history.state, "", window.location.href);
      guardPushedRef.current = true;
    }
  }, [dirty]);

  useEffect(() => {
    const onPopState = () => {
      if (!guardPushedRef.current) return;
      if (bypassRef.current) return;
      if (dirtyRef.current) {
        // Re-arm the guard and ask
        window.history.pushState(window.history.state, "", window.location.href);
        setPending({ type: "back" });
      } else {
        // Clean again: the guard entry was consumed, let the next Back work normally
        guardPushedRef.current = false;
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const allowNavigation = useCallback(() => {
    bypassRef.current = true;
  }, []);

  const leave = useCallback(() => {
    const target = pending;
    setPending(null);
    bypassRef.current = true;
    if (!target) return;
    if (target.type === "href") {
      router.push(target.href);
    } else {
      // Skip the guard entry and the current entry
      window.history.go(-2);
    }
  }, [pending, router]);

  const guardDialog = (
    <ConfirmDialog
      open={pending !== null}
      title="Leave without saving?"
      description="You have unsaved changes on this page. If you leave now they will be lost."
      confirmLabel="Leave page"
      cancelLabel="Stay and keep editing"
      tone="danger"
      onConfirm={leave}
      onCancel={() => setPending(null)}
    />
  );

  return { guardDialog, allowNavigation };
}

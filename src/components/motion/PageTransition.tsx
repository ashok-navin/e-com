"use client";

import React from "react";

// Module scope survives client navigations: the first mount is the server-rendered page load.
let hasMountedOnce = false;

/**
 * Short opacity fade for pages reached by in-app navigation. The very first page load is never
 * faded, so the first paint (and Largest Contentful Paint) is not delayed. Opacity only, so fixed
 * elements are never displaced; disabled under reduced motion (globals.css).
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const [animate] = React.useState(() => hasMountedOnce);
  React.useEffect(() => {
    hasMountedOnce = true;
  }, []);
  return <div className={animate ? "page-enter" : undefined}>{children}</div>;
}

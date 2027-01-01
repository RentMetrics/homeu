"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { analyticsOptedOut, gpcOn, needsCleanLoad, optBackInToAnalytics, optOutOfAnalytics, startGoogleAnalytics } from "@/lib/google-analytics";

/** Counts visits to the public pages. See src/lib/google-analytics.ts for when it runs. */
export function GoogleAnalytics() {
  const pathname = usePathname();
  useEffect(() => {
    // Account pages take bank details and ID documents, so reload to drop Google's script entirely.
    if (needsCleanLoad()) window.location.reload();
    else startGoogleAnalytics();
  }, [pathname]);
  return null;
}

// Re-read the setting after the button changes it.
let reread = () => {};
const subscribe = (onChange: () => void) => {
  reread = onChange;
  return () => {
    reread = () => {};
  };
};

/** The on/off control on the privacy page. */
export function AnalyticsOptOut() {
  const off = useSyncExternalStore(subscribe, analyticsOptedOut, () => null);
  if (off === null) return null;
  if (gpcOn()) return <span>Your browser sends the Global Privacy Control signal, so Google Analytics is off.</span>;
  return (
    <button
      type="button"
      className="font-medium underline underline-offset-2"
      onClick={() => {
        if (off) optBackInToAnalytics();
        else optOutOfAnalytics();
        reread();
      }}
    >
      {off ? "Google Analytics is off in this browser. Turn it back on" : "Turn off Google Analytics in this browser"}
    </button>
  );
}

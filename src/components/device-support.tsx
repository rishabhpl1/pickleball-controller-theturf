"use client";
import { useEffect } from "react";
export function DeviceSupport() {
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    let disposed = false;
    let lock: WakeLockSentinel | undefined;
    const acquire = async () => {
      if (
        disposed ||
        document.visibilityState !== "visible" ||
        !("wakeLock" in navigator) ||
        lock
      )
        return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (disposed) {
          await next.release();
          return;
        }
        lock = next;
        next.addEventListener("release", () => {
          lock = undefined;
        });
      } catch {
        /* Optional capability; browser may deny on low battery. */
      }
    };
    void acquire();
    document.addEventListener("visibilitychange", acquire);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", acquire);
      void lock?.release().catch(() => {});
    };
  }, []);
  return null;
}

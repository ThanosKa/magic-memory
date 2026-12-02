"use client";

import { useMountEffect } from "@/hooks/use-mount-effect";
import { initWebVitals } from "@/lib/seo/core-web-vitals";

export function WebVitalsTracker() {
  useMountEffect(() => {
    initWebVitals();
  });

  return null;
}

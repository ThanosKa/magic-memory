import { useEffect, type EffectCallback } from "react";

export function useMountEffect(effect: EffectCallback) {
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- runs once after mount by design; the effect from the first render is the one that runs
  useEffect(effect, []);
}

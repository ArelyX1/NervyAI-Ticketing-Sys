import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useProgress } from "@react-three/drei";

import { signalBootReady } from "./boot";
import { markBootReady } from "./timeline";

// Bridges Drei's loading manager to the DOM boot window + timeline freeze.
export default function BootLoader() {
  const { active, progress, loaded, total } = useProgress();
  const signaled = useRef(false);
  const settled = useRef(0);
  const last = useRef(-1);

  const emit = (pct: number) => {
    const p = Math.max(0, Math.min(100, pct));
    if (p === last.current) return;
    last.current = p;
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("nervy:boot-progress", {
          detail: { progress: p, loaded, total, active },
        })
      );
    }
  };

  useEffect(() => {
    const pct = total === 0 && !active ? 100 : progress;
    emit(pct);
  }, [progress, loaded, total, active]);

  useFrame((state) => {
    // Cap reported progress at 99 until truly ready, so the log/progress can
    // stretch across the full load and we don't jump to 100 early.
    let pct = total === 0 && !active ? 100 : progress;
    if (pct >= 100 && active) pct = 99;
    if (signaled.current) { emit(100); return; }

    // Ready when loader is idle and either everything loaded or nothing to load.
    const done = !active && (total === 0 || (loaded > 0 && loaded === total) || progress >= 100);
    if (done) {
      settled.current += state.clock.getDelta();
      emit(99); // hold at 99 while settling
      // small settle so first GPU compile/frame is out of the way
      if (settled.current > 0.05) {
        signaled.current = true;
        markBootReady(state.clock.elapsedTime);
        emit(100);
        signalBootReady();
      }
    } else {
      settled.current = 0;
      emit(Math.min(pct, 99));
    }
  });

  // Fallback: if nothing ever loads through the manager, don't hang forever.
  useEffect(() => {
    const id = window.setTimeout(() => {
      if (signaled.current) return;
      signaled.current = true;
      emit(100);
      signalBootReady();
    }, 8000);
    return () => window.clearTimeout(id);
  }, []);

  return null;
}

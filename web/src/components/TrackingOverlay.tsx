import { useEffect, useRef } from "react";

import { motionTracker } from "./motionTracking";

const BOX_COUNT = 15;

const BASE_SIZES: Array<[number, number]> = [
  [54, 40],
  [92, 66],
  [38, 30],
  [120, 84],
  [70, 52],
  [46, 36],
  [104, 74],
  [62, 46],
  [82, 60],
  [34, 26],
  [112, 80],
  [50, 38],
  [76, 56],
  [96, 70],
  [44, 32],
];

function hash01(value: number): number {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

// DOM overlay driven by real projected positions from the 3D scene, in the
// spirit of an OpenCV tracker: boxes hop between targets at high frequency,
// flicker in and out, and change size on every hop.
export default function TrackingOverlay() {
  const overlay = useRef<HTMLDivElement>(null);
  const boxes = useRef<Array<HTMLDivElement | null>>([]);
  const bars = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    let frame = 0;
    const loop = () => {
      const now = performance.now();
      const seconds = now * 0.001;
      if (overlay.current) {
        overlay.current.style.opacity = motionTracker.visible ? "1" : "0";
      }
      const points = motionTracker.points;
      // Only track targets that are actually on screen, otherwise all boxes
      // would point at stale off-viewport positions.
      const active = points.filter((point) => point.active);
      const pool = active.length > 0 ? active : points;

      for (let i = 0; i < BOX_COUNT; i++) {
        const element = boxes.current[i];
        if (!element) continue;

        // 160-520 ms per hop, all boxes out of phase.
        const hopRate = 160 + (i % 5) * 90;
        const hop = Math.floor(now / hopRate);
        const pointIndex = Math.floor(
          hash01(i * 7.13 + hop * 1.91) * pool.length
        );
        const point = pool[pointIndex];

        const [baseWidth, baseHeight] = BASE_SIZES[i];
        const wobble =
          0.45 + hash01(i * 3.7 + Math.floor(now / 180)) * 1.2;
        const width = Math.round(baseWidth * wobble);
        const height = Math.round(baseHeight * wobble);

        // Burst + flicker: boxes vanish and reappear elsewhere quickly.
        const burst = Math.sin(seconds * 2.4 + i * 1.9) > -0.15;
        const flicker = hash01(i * 11 + Math.floor(now / 80)) > 0.2;
        const active = point.active && burst && flicker;

        element.style.opacity = active ? "1" : "0";
        element.style.width = `${width}px`;
        element.style.height = `${height}px`;
        element.style.transform = `translate3d(${point.x - width / 2}px, ${
          point.y - height / 2
        }px, 0)`;

        const tag = element.querySelector(".cv-tag");
        if (tag) {
          const confidence = (
            0.35 + hash01(i + Math.floor(now / 260)) * 0.64
          ).toFixed(2);
          tag.textContent = `${point.label} ${confidence}`;
        }

        const bar = bars.current[i];
        if (bar) {
          const confidence = 20 + hash01(i * 5 + hop) * 80;
          bar.style.width = `${confidence}%`;
        }
      }
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div ref={overlay} className="cv-overlay" aria-hidden="true">
      {Array.from({ length: BOX_COUNT }, (_, i) => (
        <div
          key={i}
          ref={(element) => {
            boxes.current[i] = element;
          }}
          className="cv-box"
          style={{ width: BASE_SIZES[i][0], height: BASE_SIZES[i][1], opacity: 0 }}
        >
          <span className="cv-tag" />
          <span className="cv-cross" />
          <span className="cv-bar-track">
            <span
              className="cv-bar"
              ref={(element) => {
                bars.current[i] = element;
              }}
            />
          </span>
        </div>
      ))}
      <div className="cv-scan" />
    </div>
  );
}

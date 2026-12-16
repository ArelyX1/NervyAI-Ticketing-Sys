import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";

import { createAudioEngine, type AudioEngine } from "../audio/AudioEngine";
import SpectrogramWaterfall, { type SpectrogramProps } from "./SpectrogramWaterfall";

export type MusicSpectrogramProps = {
  /** Audio source URL (e.g. /music/track.mp3) */
  src: string;
  /** Start playing on mount? (will still require user gesture in most browsers) */
  autoPlay?: boolean;
  /** Spectrogram visual options */
  bins?: number;
  rows?: number;
  height?: number;
  freqScale?: SpectrogramProps["freqScale"];
  colorMap?: SpectrogramProps["colorMap"];
  noiseFloor?: number;
  className?: string;
};

/**
 * Modular music-reactive spectrogram panel.
 * Owns its audio engine + small R3F scene. Drop into any window/container.
 */
export default function MusicSpectrogram({
  src,
  autoPlay = false,
  bins = 96,
  rows = 100,
  height = 1.5,
  freqScale = "log",
  colorMap = "inferno",
  noiseFloor = 0.1,
  className = "",
}: MusicSpectrogramProps) {
  const engineRef = useRef<AudioEngine | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // keep analyser in state so R3F scene sees it
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const ensureEngine = () => {
    if (engineRef.current) return engineRef.current;
    const engine = createAudioEngine({ src, fftSize: 2048, smoothingTimeConstant: 0.7, loop: true, volume: 0.8 });
    engineRef.current = engine;
    setAnalyser(engine.analyser);
    setReady(true);
    // sync playing state
    engine.audio.addEventListener("play", () => setPlaying(true));
    engine.audio.addEventListener("pause", () => setPlaying(false));
    engine.audio.addEventListener("ended", () => setPlaying(false));
    return engine;
  };

  useEffect(() => {
    if (!autoPlay) return;
    // best-effort; browsers may block
    try {
      const e = ensureEngine();
      e.play().catch(() => { /* needs gesture */ });
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, src]);

  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const toggle = async () => {
    setError(null);
    try {
      const e = ensureEngine();
      await e.toggle();
    } catch (err) {
      setError("audio blocked");
      console.warn(err);
    }
  };

  return (
    <div
      className={`music-spectrogram ${className}`.trim()}
      style={{ width: "100%", height: "100%", position: "relative", background: "#0d100d" }}
    >
      <Canvas
        dpr={[1, 1.5]}
        camera={{ position: [0, 2.2, 3.6], fov: 45, near: 0.1, far: 50 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <color attach="background" args={["#0d100d"]} />
        <fog attach="fog" args={["#0d100d", 4, 10]} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[2, 4, 2]} intensity={1.1} color="#ffe8c8" />
        <directionalLight position={[-3, 2, -2]} intensity={0.35} color="#88a0ff" />
        <Suspense fallback={null}>
          <SpectrogramWaterfall
            analyser={analyser}
            bins={bins}
            rows={rows}
            width={4.6}
            depth={4.0}
            height={height}
            freqScale={freqScale}
            colorMap={colorMap}
            noiseFloor={noiseFloor}
          />
        </Suspense>
        {/* Static floor grid for context */}
        <gridHelper args={[6, 12, "#2a3a2a", "#1a241a"]} position={[0, -0.46, 0]} />
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          minPolarAngle={Math.PI / 4}
          maxPolarAngle={Math.PI / 2.2}
          minAzimuthAngle={-0.6}
          maxAzimuthAngle={0.6}
        />
      </Canvas>

      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause music" : "Play music"}
        style={{
          position: "absolute",
          left: 8,
          bottom: 8,
          zIndex: 5,
          fontFamily: "var(--pixel, monospace)",
          fontSize: 13,
          lineHeight: 1,
          padding: "5px 8px",
          color: "#d8e6d2",
          background: "rgba(20, 30, 22, 0.72)",
          border: "1px solid rgba(140, 170, 140, 0.45)",
          cursor: "pointer",
          letterSpacing: "0.5px",
          backdropFilter: "blur(2px)",
        }}
      >
        {playing ? "■ STOP" : "▶ PLAY"}
      </button>

      {!ready && !playing && (
        <div
          style={{
            position: "absolute",
            right: 8,
            bottom: 10,
            fontFamily: "var(--pixel, monospace)",
            fontSize: 12,
            color: "rgba(200, 220, 200, 0.55)",
            pointerEvents: "none",
          }}
        >
          spectrogram / click play
        </div>
      )}
      {error && (
        <div
          style={{
            position: "absolute",
            right: 8,
            bottom: 10,
            fontFamily: "var(--pixel, monospace)",
            fontSize: 12,
            color: "#e8a0a0",
            pointerEvents: "none",
          }}
        >
          {error}
        </div>
      )}
    </div>
  );
}

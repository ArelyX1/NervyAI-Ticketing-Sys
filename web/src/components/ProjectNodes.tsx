import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";

import { smoothstep, timelineTime } from "./timeline";

interface ProjectDef {
  src: string;
  title: string;
  // where the frame sits (world)
  position: [number, number, number];
  // neuron anchor it connects to
  anchor: [number, number, number];
  scale: number;
  rot: [number, number, number];
}

// A few project "windows" wired into the neuron field.
// Swap src/title entries to show real projects.
const PROJECTS: ProjectDef[] = [
  {
    src: "/adan_creation_art.avif",
    title: "PROYECTO_01",
    position: [-4.8, 2.2, -20.2],
    anchor: [-2.8, 1.2, -20.8],
    scale: 1.15,
    rot: [-0.02, 0.18, 0.01],
  },
  {
    src: "/adan_creation_art.avif",
    title: "PROYECTO_02",
    position: [5.2, -1.4, -21.6],
    anchor: [3.1, -0.8, -21.8],
    scale: 0.95,
    rot: [0.03, -0.2, -0.01],
  },
  {
    src: "/adan_creation_art.avif",
    title: "PROYECTO_03",
    position: [-3.6, -2.8, -23.2],
    anchor: [-1.6, -1.8, -23.0],
    scale: 0.85,
    rot: [0.04, 0.14, 0.015],
  },
  {
    src: "/adan_creation_art.avif",
    title: "PROYECTO_04",
    position: [3.8, 2.8, -24.0],
    anchor: [1.8, 1.8, -23.5],
    scale: 0.75,
    rot: [-0.03, -0.16, -0.01],
  },
];

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Monochrome green tint + scanlines + vignette so images match the aesthetic.
const FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 uv = vUv;
    vec4 tex = texture2D(uMap, uv);
    float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    // green-ink monochrome
    vec3 ink = vec3(0.18, 0.28, 0.20);
    vec3 paper = vec3(0.91, 0.92, 0.87);
    vec3 toned = mix(ink, paper, smoothstep(0.05, 0.95, luma));
    // subtle scanlines
    float scan = 0.96 + 0.04 * sin(uv.y * 420.0 + uTime * 0.8);
    // vignette
    vec2 d = uv - 0.5;
    float vig = 1.0 - dot(d, d) * 0.55;
    vec3 color = toned * scan * vig;
    // slight green bleed
    color.g *= 1.06;
    gl_FragColor = vec4(color, uOpacity);
  }
`;

function ProjectFrame({ def, index }: { def: ProjectDef; index: number }) {
  const texture = useLoader(THREE.TextureLoader, def.src);
  const group = useRef<THREE.Group>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const lineMat = useRef<THREE.LineBasicMaterial>(null);
  const borderMat = useRef<THREE.LineBasicMaterial>(null);

  useEffect(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
  }, [texture]);

  const uniforms = useMemo(
    () => ({
      uMap: { value: texture },
      uTime: { value: 0 },
      uOpacity: { value: 0 },
    }),
    [texture]
  );

  const { lineGeom, borderGeom } = useMemo(() => {
    // connection line: neuron anchor -> frame edge
    const a = new THREE.Vector3(...def.anchor);
    const b = new THREE.Vector3(def.position[0], def.position[1], def.position[2]);
    // stop at frame edge
    const dir = b.clone().sub(a);
    const end = a.clone().add(dir.multiplyScalar(0.82));
    const mid = a.clone().lerp(end, 0.5);
    mid.y += 0.25;
    mid.z += 0.12;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, end);
    const pts = curve.getPoints(16);
    const lineGeom = new THREE.BufferGeometry().setFromPoints(pts);

    // frame border (slightly larger than image plane)
    const w = 1.6 * def.scale;
    const h = 1.0 * def.scale;
    const z = 0.01;
    const borderPts = [
      new THREE.Vector3(-w / 2 - 0.06, -h / 2 - 0.18, z),
      new THREE.Vector3(w / 2 + 0.06, -h / 2 - 0.18, z),
      new THREE.Vector3(w / 2 + 0.06, h / 2 + 0.06, z),
      new THREE.Vector3(-w / 2 - 0.06, h / 2 + 0.06, z),
      new THREE.Vector3(-w / 2 - 0.06, -h / 2 - 0.18, z),
    ];
    const borderGeom = new THREE.BufferGeometry().setFromPoints(borderPts);
    return { lineGeom, borderGeom };
  }, [def]);

  useEffect(() => {
    return () => {
      lineGeom.dispose();
      borderGeom.dispose();
      material.current?.dispose();
    };
  }, [lineGeom, borderGeom]);

  useFrame((state) => {
    const t = timelineTime(state.clock.elapsedTime);
    const reveal = smoothstep(12.5 + index * 0.35, 14.2 + index * 0.35, t);
    if (group.current) {
      group.current.visible = reveal > 0.001;
      // gentle float, very cheap
      group.current.position.y =
        def.position[1] + Math.sin(t * 0.35 + index) * 0.04;
    }
    if (material.current) {
      material.current.uniforms.uTime.value = t;
      material.current.uniforms.uOpacity.value = reveal * 0.92;
    }
    if (lineMat.current) lineMat.current.opacity = reveal * 0.55;
    if (borderMat.current) borderMat.current.opacity = reveal * 0.85;
  });

  const w = 1.6 * def.scale;
  const h = 1.0 * def.scale;

  return (
    <group>
      {/* synapse/connection to neuron */}
      <line>
        <primitive attach="geometry" object={lineGeom} />
        <lineBasicMaterial
          ref={lineMat}
          color="#3f5a45"
          transparent
          opacity={0}
          depthWrite={false}
        />
      </line>

      <group ref={group} position={def.position} rotation={def.rot}>
        {/* window frame border */}
        <line>
          <primitive attach="geometry" object={borderGeom} />
          <lineBasicMaterial
            ref={borderMat}
            color="#1a2a1e"
            transparent
            opacity={0}
            depthWrite={false}
          />
        </line>
        {/* title bar */}
        <mesh position={[0, h / 2 + 0.16, 0]}>
          <planeGeometry args={[w + 0.12, 0.2]} />
          <meshBasicMaterial color="#18251b" transparent opacity={0.9} />
        </mesh>
        {/* image */}
        <mesh>
          <planeGeometry args={[w, h]} />
          <shaderMaterial
            ref={material}
            uniforms={uniforms}
            vertexShader={VERT}
            fragmentShader={FRAG}
            transparent
            depthWrite={false}
          />
        </mesh>
        {/* small terminal dot at anchor end */}
      </group>

      {/* anchor dot on neuron side */}
      <mesh position={def.anchor}>
        <circleGeometry args={[0.05, 10]} />
        <meshBasicMaterial color="#3f5a45" transparent opacity={0.8} />
      </mesh>
    </group>
  );
}

export default function ProjectNodes() {
  return (
    <group>
      {PROJECTS.map((def, i) => (
        <ProjectFrame key={def.title + i} def={def} index={i} />
      ))}
    </group>
  );
}

import React, { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { KPI } from "./data";

const CARD_W = 2.9;
const CARD_H = 2.2;
const CARD_D = 0.2;
const GAP = 0.55;

interface KPICardProps {
  kpi: KPI;
  index: number;
  active: boolean;
  waveTime: number;
  mouse: { x: number; y: number };
  onClick?: () => void;
}

export function KPICard({
  kpi,
  index,
  active,
  waveTime,
  mouse,
  onClick,
}: KPICardProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);

  // Refresh wave: each card bobs based on waveTime + index offset
  const wave = Math.sin(waveTime + index * 0.9) * 0.18;

  useFrame(() => {
    if (!meshRef.current) return;
    // Hover elevation + tilt toward mouse
    const targetZ = (hover ? 0.15 : 0) + wave;
    meshRef.current.position.z += (targetZ - meshRef.current.position.z) * 0.12;
    // Tilt toward mouse cursor (subtle)
    const dx = mouse.x - meshRef.current.position.x;
    const dy = mouse.y - meshRef.current.position.y;
    const targetRotX = dy * 0.015;
    const targetRotY = -dx * 0.015;
    meshRef.current.rotation.x += (targetRotX - meshRef.current.rotation.x) * 0.1;
    meshRef.current.rotation.y += (targetRotY - meshRef.current.rotation.y) * 0.1;
    if (active) {
      meshRef.current.rotation.z += 0.008;
    }
  });

  return (
    <group
      onPointerOver={() => setHover(true)}
      onPointerOut={() => setHover(false)}
      onClick={onClick}
      cursor="pointer"
    >
      <mesh
        ref={meshRef}
        castShadow
        receiveShadow
        geometry={new RoundedBoxGeometry(CARD_W, CARD_H, CARD_D, 0.09, 5)}
        material={new THREE.MeshPhysicalMaterial({
          color: "#ffffff",
          metalness: 0,
          roughness: 0.34,
          clearcoat: 0.8,
          clearcoatRoughness: 0.12,
        })}
      />
      <Html
        as="div"
        center
        distanceFactor={5.5}
        style={{
          pointerEvents: "none",
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
          padding: 16,
          fontFamily:
            '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
          color: "#0f172a",
        }}
      >
        <div
          style={{
            fontSize: 10.5,
            fontWeight: 700,
            letterSpacing: 0.12,
            textTransform: "uppercase",
            color: "#64748b",
            marginBottom: 6,
          }}
        >
          {kpi.label}
        </div>
        <div style={{ fontSize: 21, fontWeight: 800, letterSpacing: -0.02, marginBottom: 3 }}>
          {kpi.value}
        </div>
        <div style={{ fontSize: 10, color: "#64748b", fontWeight: 500 }}>
          {kpi.sub}
        </div>
        <div
          style={{
            marginTop: 10,
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 10px",
            borderRadius: 999,
            background: `${kpi.badge.color}15`,
            color: kpi.badge.color,
            fontSize: 9.5,
            fontWeight: 700,
            border: `1px solid ${kpi.badge.color}44`,
          }}
        >
          {kpi.badge.text}
        </div>
      </Html>
    </group>
  );
}

export function KPIStrip({
  kpis,
  activeId,
  waveTime,
  mouse,
  onKpiClick,
}: {
  kpis: KPI[];
  activeId: string | null;
  waveTime: number;
  mouse: { x: number; y: number };
  onKpiClick: (id: string) => void;
}) {
  const count = kpis.length;
  const totalW = count * CARD_W + (count - 1) * GAP;
  const startX = -totalW / 2 + CARD_W / 2;

  return (
    <group position={[1.2, 2.6, 0]}>
      {kpis.map((kpi, i) => {
        const x = startX + i * (CARD_W + GAP);
        const active = kpi.id === activeId;
        return (
          <KPICard
            key={kpi.id}
            kpi={kpi}
            index={i}
            active={active}
            waveTime={waveTime}
            mouse={mouse}
            onClick={() => onKpiClick(kpi.id)}
          />
        );
      })}
    </group>
  );
}

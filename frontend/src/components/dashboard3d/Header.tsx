import React, { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Play, Download, RefreshCw } from "lucide-react";

interface PillButtonProps {
  label: string;
  x: number;
  primary?: boolean;
  onClick?: () => void;
  icon?: React.ReactNode;
}

function PillButton({ label, x, primary = false, onClick, icon }: PillButtonProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [down, setDown] = useState(false);

  useFrame(() => {
    if (!meshRef.current) return;
    const targetZ = down ? -0.12 : 0;
    meshRef.current.position.z += (targetZ - meshRef.current.position.z) * 0.15;
    const targetY = 0;
    meshRef.current.position.y += (targetY - meshRef.current.position.y) * 0.1;
  });

  const bgColor = primary ? "#0066ff" : "#ffffff";
  const textColor = primary ? "#ffffff" : "#0f172a";

  return (
    <group
      position={[x, 0, 0]}
      onPointerDown={() => setDown(true)}
      onPointerUp={() => setDown(false)}
      onPointerLeave={() => setDown(false)}
      onClick={onClick}
      cursor="pointer"
    >
      <mesh
        ref={meshRef}
        castShadow
        receiveShadow
        geometry={new RoundedBoxGeometry(2.6, 0.5, 0.18, 0.14, 4)}
        material={new THREE.MeshPhysicalMaterial({
          color: bgColor,
          metalness: 0,
          roughness: primary ? 0.18 : 0.3,
          clearcoat: primary ? 0.9 : 0.5,
          clearcoatRoughness: 0.1,
        })}
      />
      <Html
        as="div"
        center
        distanceFactor={5}
        style={{
          pointerEvents: "none",
          display: "flex",
          alignItems: "center",
          gap: 0.45,
          fontSize: 12.5,
          fontWeight: 600,
          color: textColor,
          fontFamily:
            '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
        }}
      >
        {icon}
        {label}
      </Html>
    </group>
  );
}

interface HeaderProps {
  onRefresh: () => void;
}

export function Header({ onRefresh }: HeaderProps) {
  return (
    <group position={[1.2, 5.9, 0.16]}>
      {/* Title */}
      <mesh
        castShadow
        geometry={new RoundedBoxGeometry(5.6, 0.75, 0.35, 0.1, 4)}
        material={new THREE.MeshPhysicalMaterial({
          color: "#0f172a",
          metalness: 0,
          roughness: 0.3,
          clearcoat: 0.6,
          clearcoatRoughness: 0.1,
        })}
      />
      <Html
        as="div"
        center
        distanceFactor={5}
        style={{
          pointerEvents: "none",
          fontSize: 20,
          fontWeight: 800,
          letterSpacing: -0.02,
          color: "#ffffff",
          fontFamily:
            '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
        }}
      >
        Operations Dashboard
      </Html>
      <Html
        as="div"
        center
        distanceFactor={5}
        style={{
          pointerEvents: "none",
          marginTop: 14,
          fontSize: 11.5,
          color: "#64748b",
          fontFamily:
            '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
          maxWidth: 300,
          lineHeight: 1.4,
        }}
      >
        Live overview of your LLM services, subscriptions, alerts, and VM inventory.
      </Html>

      {/* Controls row */}
      <group position={[3.6, -1.1, 0.16]}>
        <PillButton label="Usage window: 30 days" x={-3.4} icon={<Play size={13} strokeWidth={2} color="#0f172a" />} />
        <PillButton label="Export CSV" x={-0.2} icon={<Download size={13} strokeWidth={2} color="#0f172a" />} />
        <PillButton
          label="Refresh"
          x={3.0}
          primary
          icon={<RefreshCw size={13} strokeWidth={2} color="#ffffff" />}
          onClick={onRefresh}
        />
      </group>
    </group>
  );
}

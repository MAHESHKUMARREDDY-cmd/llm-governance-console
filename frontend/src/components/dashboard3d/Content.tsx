import React, { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { Module } from "./data";

const CARD_W = 3.5;
const CARD_H = 1.95;
const CARD_D = 0.22;
const GAP = 0.55;

interface ContentCardProps {
  module: Module;
  x: number;
  mouse: { x: number; y: number };
  toggleGauge: () => void;
  gaugeVisible: boolean;
}

export function ContentCard({
  module,
  x,
  mouse,
  toggleGauge,
  gaugeVisible,
}: ContentCardProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(false);

  useFrame(() => {
    if (!meshRef.current) return;
    const targetZ = hover ? 0.15 : 0;
    meshRef.current.position.z += (targetZ - meshRef.current.position.z) * 0.12;
    const dx = mouse.x - meshRef.current.position.x;
    const dy = mouse.y - meshRef.current.position.y;
    meshRef.current.rotation.x += ((dy * 0.015) - meshRef.current.rotation.x) * 0.1;
    meshRef.current.rotation.y += ((-dx * 0.015) - meshRef.current.rotation.y) * 0.1;
  });

  const renderBody = () => {
    if (module.banner) {
      return (
        <group>
          <mesh
            geometry={new RoundedBoxGeometry(CARD_W - 0.5, 0.62, 0.05, 0.06, 4)}
            material={new THREE.MeshPhysicalMaterial({
              color: module.banner.color,
              metalness: 0,
              roughness: 0.45,
            })}
          />
          <Html
            as="div"
            center
            distanceFactor={5}
            style={{
              pointerEvents: "none",
              fontSize: 10.5,
              color: "#7a5a0f",
              fontWeight: 600,
              fontFamily:
                '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
              lineHeight: 1.45,
              padding: "0 10px",
            }}
          >
            {module.banner.text}
          </Html>
        </group>
      );
    }
    if (module.subItems) {
      return (
        <group>
          {module.subItems.map((sub, si) => (
            <group key={sub.title} position={[0, 0.62 - si * 0.85, 0.06]}>
              <mesh
                geometry={new RoundedBoxGeometry(CARD_W - 0.6, 0.72, 0.05, 0.07, 4)}
                material={new THREE.MeshPhysicalMaterial({
                  color: "#f8fafc",
                  metalness: 0,
                  roughness: 0.4,
                })}
              />
              <Html
                as="div"
                center
                distanceFactor={5}
                style={{
                  pointerEvents: "none",
                  display: "flex",
                  flexDirection: "column",
                  gap: 2,
                  fontFamily: '"Inter", sans-serif',
                }}
              >
                <div style={{ fontSize: 11.5, fontWeight: 700, color: "#0f172a" }}>
                  {sub.title}
                </div>
                <div style={{ fontSize: 9.5, color: "#475569", fontFamily: '"JetBrains Mono", monospace' }}>
                  {sub.value}
                </div>
                {sub.badge && (
                  <div
                    style={{
                      marginTop: 4,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 5,
                      padding: "2px 8px",
                      borderRadius: 999,
                      background: `${sub.badge.color}18`,
                      color: sub.badge.color,
                      fontSize: 8.5,
                      fontWeight: 800,
                      border: `1px solid ${sub.badge.color}55`,
                    }}
                  >
                    {sub.badge.text}
                  </div>
                )}
              </Html>
            </group>
          ))}
        </group>
      );
    }
    if (module.services) {
      return (
        <group>
          {module.services.map((s, si) => (
            <group key={s.id} position={[0, 0.5 - si * 0.62, 0.06]}>
              <mesh
                geometry={new CircleGeometryInline(0.14, 24)}
                material={new THREE.MeshPhysicalMaterial({
                  color: s.status === "ok" ? "#10b981" : s.status === "warn" ? "#f59e0b" : "#ef4444",
                  metalness: 0,
                  roughness: 0.2,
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
                  gap: 8,
                  fontSize: 11,
                  fontWeight: 500,
                  color: "#0f172a",
                  fontFamily: '"Inter", sans-serif',
                }}
              >
                <span
                  style={{
                    width: 9, height: 9, borderRadius: "50%",
                    background: s.status === "ok" ? "#10b981" : s.status === "warn" ? "#f59e0b" : "#ef4444",
                    boxShadow: s.status === "ok" ? "0 0 10px #10b98188" : "none",
                    display: "inline-block",
                  }}
                />
                {s.name}
                {s.status === "ok" && (
                  <span style={{ fontSize: 9, color: "#10b981", fontWeight: 700 }}>
                    OK
                  </span>
                )}
              </Html>
            </group>
          ))}
          {gaugeVisible && (
            <group position={[0, -1.15, 0.06]}>
              <mesh
                geometry={new TorusGeometryInline(0.5, 0.07, 16, 64)}
                material={new THREE.MeshPhysicalMaterial({
                  color: "#0066ff",
                  metalness: 0.2,
                  roughness: 0.2,
                })}
              />
              <Html as="div" center distanceFactor={5} style={{ pointerEvents: "none", marginTop: 8, fontSize: 10, color: "#64748b", fontFamily: '"Inter", sans-serif' }}>
                Live-data donut gauge (toggle)
              </Html>
            </group>
          )}
        </group>
      );
    }
    return (
      <Html
        as="div"
        center
        distanceFactor={5}
        style={{
          pointerEvents: "none",
          fontSize: 11.5,
          color: "#475569",
          fontFamily:
            '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
          lineHeight: 1.5,
          textAlign: "center",
          maxWidth: CARD_W * 90,
        }}
      >
        {module.body}
      </Html>
    );
  };

  return (
    <group
      position={[x, 0, 0]}
      onPointerOver={() => setHover(true)}
      onPointerOut={() => setHover(false)}
      cursor="pointer"
    >
      <>
        <mesh
          ref={meshRef}
          castShadow
          receiveShadow
          geometry={new RoundedBoxGeometry(CARD_W, CARD_H, CARD_D, 0.08, 5)}
          material={new THREE.MeshPhysicalMaterial({
            color: "#ffffff",
            metalness: 0,
            roughness: 0.34,
            clearcoat: 0.8,
            clearcoatRoughness: 0.12,
          })}
        />
        {/* Header label */}
        <Html
          as="div"
          center
          distanceFactor={5}
          style={{
            pointerEvents: "none",
            marginTop: -CARD_H / 2 + 14,
            fontSize: 13,
            fontWeight: 700,
            color: "#0f172a",
            fontFamily: '"Inter", sans-serif',
            textAlign: "center",
          }}
        >
          {module.title}
        </Html>
        {/* Top-right link */}
        {module.link && (
          <Html
            as="div"
            center
            distanceFactor={5}
            style={{
              pointerEvents: "auto",
              marginTop: -CARD_H / 2 + 16,
              marginLeft: CARD_W / 2 - 60,
              fontSize: 10,
              fontWeight: 600,
              color: "#0066ff",
              fontFamily: '"Inter", sans-serif',
              textDecoration: "underline",
              textDecorationStyle: "dotted",
              cursor: "pointer",
            }}
            onClick={(e) => {
              e.stopPropagation();
            }}
          >
            {module.linkLabel}
          </Html>
        )}
        {/* Badge */}
        {module.badge && (
          <Html
            as="div"
            center
            distanceFactor={5}
            style={{
              pointerEvents: "none",
              marginTop: -CARD_H / 2 + 16,
              marginLeft: CARD_W / 2 - 55,
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              padding: "2px 8px",
              borderRadius: 999,
              background: `${module.badge.color}18`,
              color: module.badge.color,
              fontSize: 9,
              fontWeight: 800,
              border: `1px solid ${module.badge.color}55`,
            }}
          >
            {module.badge.text}
          </Html>
        )}
        {/* Body */}
        <group position={[0, 0, 0.06]}>{renderBody()}</group>
      </>
    </group>
  );
}

// Inline geometries to avoid extra imports
function CircleGeometryInline(radius: number, segments: number) {
  return new THREE.CircleGeometry(radius, segments);
}
function TorusGeometryInline(r: number, tube: number, rs: number, ts: number) {
  return new THREE.TorusGeometry(r, tube, rs, ts);
}

export function ContentGrid({
  modules,
  mouse,
  toggleGauge,
  gaugeVisible,
}: {
  modules: Module[];
  mouse: { x: number; y: number };
  toggleGauge: () => void;
  gaugeVisible: boolean;
}) {
  const rows = [
    [modules[0], modules[1]],
    [modules[2], modules[3]],
    [modules[4], modules[5]],
    [modules[6], modules[7]],
  ];
  const startY = 0.45;
  const rowH = CARD_H + GAP;

  return (
    <group position={[2.6, -0.4, 0]}>
      {rows.map((row, ri) => {
        const y = startY - ri * rowH;
        return (
          <group key={ri} position={[0, y, 0]}>
            {row.map((m, ci) => {
              const x = ci === 0 ? -CARD_W / 2 - GAP / 2 : CARD_W / 2 + GAP / 2;
              return (
                <ContentCard
                  key={m.id}
                  module={m}
                  x={x}
                  mouse={mouse}
                  toggleGauge={toggleGauge}
                  gaugeVisible={gaugeVisible}
                />
              );
            })}
          </group>
        );
      })}
    </group>
  );
}

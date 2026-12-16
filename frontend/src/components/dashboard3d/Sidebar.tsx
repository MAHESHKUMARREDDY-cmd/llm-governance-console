import React, { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  LayoutDashboard,
  Server,
  Cloud,
  ServerCog,
  ClipboardList,
  Users,
  ShieldCheck,
  KeyRound,
  BarChart3,
  Sparkles,
  Settings,
  LogOut,
} from "lucide-react";
import { dashboardData, ELECTRIC_BLUE } from "./data";

const CARD_DEPTH = 0.22;
const SIDEBAR_X = -7.5;
const SIDEBAR_W = 3.4;
const SIDEBAR_H = 13.4;
const SIDEBAR_D = 0.25;
const ITEM_H = 0.62;
const ITEM_GAP = 0.16;

interface LucideIconComponent {
  (props: React.SVGProps<SVGSVGElement>): JSX.Element;
}

const ICONS: Record<string, LucideIconComponent> = {
  LayoutDashboard,
  Server,
  Cloud,
  ServerCog,
  ClipboardList,
  Users,
  ShieldCheck,
  KeyRound,
  BarChart3,
  Sparkles,
  Settings,
};

interface SectionHeaderProps {
  title: string;
  y: number;
}

function SectionHeader({ title, y }: SectionHeaderProps) {
  return (
    <group position={[0, y, 0.16]}>
      <mesh
        castShadow
        receiveShadow
        geometry={new RoundedBoxGeometry(SIDEBAR_W - 0.5, 0.2, 0.06, 0.03, 4)}
        material={new THREE.MeshPhysicalMaterial({
          color: "#eef1f6",
          metalness: 0,
          roughness: 0.45,
          transparent: true,
          opacity: 0.55,
        })}
      />
      <Html
        as="div"
        center
        distanceFactor={6}
        style={{
          pointerEvents: "none",
          fontSize: 10,
          fontWeight: 700,
          letterSpacing: 0.16,
          textTransform: "uppercase",
          color: "#475569",
          fontFamily:
            '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
        }}
      >
        {title}
      </Html>
    </group>
  );
}

interface NavButtonProps {
  item: any;
  active: boolean;
  hovered: boolean;
  y: number;
  onClick: () => void;
  baseColor: string;
}

function NavButton({
  item,
  active,
  hovered,
  y,
  onClick,
  baseColor,
}: NavButtonProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hover, setHover] = useState(hovered);
  const protrusion = active ? 0.22 : hover ? 0.12 : 0;

  useFrame(() => {
    if (!meshRef.current) return;
    const targetZ = protrusion;
    meshRef.current.position.z += (targetZ - meshRef.current.position.z) * 0.12;
    const targetY = y;
    meshRef.current.position.y += (targetY - meshRef.current.position.y) * 0.1;
  });

  const isActive = active;
  const pillColor = isActive ? ELECTRIC_BLUE : "#ffffff";
  const textColor = isActive ? "#ffffff" : "#334155";

  return (
    <group
      position={[0, y, 0]}
      onPointerOver={() => setHover(true)}
      onPointerOut={() => setHover(false)}
      onClick={onClick}
      cursor="pointer"
    >
      <mesh
        ref={meshRef}
        castShadow
        receiveShadow
        geometry={new RoundedBoxGeometry(SIDEBAR_W - 0.7, ITEM_H, CARD_DEPTH, 0.12, 4)}
        material={new THREE.MeshPhysicalMaterial({
          color: pillColor,
          metalness: 0,
          roughness: isActive ? 0.2 : 0.35,
          clearcoat: isActive ? 0.9 : 0.4,
          clearcoatRoughness: 0.15,
        })}
      />
      <Html
        as="div"
        center
        distanceFactor={5.5}
        style={{
          pointerEvents: "none",
          display: "flex",
          alignItems: "center",
          gap: 0.5,
          fontSize: 13,
          fontWeight: 600,
          color: textColor,
          fontFamily:
            '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
        }}
      >
        {ICONS[item.label.toLowerCase().replace(/\s+/g, "")] ? (
          <span style={{ fontSize: 14, color: textColor }}>
            {"▣"}
          </span>
        ) : null}
        {item.label}
      </Html>
    </group>
  );
}

const SECTION_ORDER = ["OVERVIEW", "INFRASTRUCTURE", "GOVERNANCE", "INSIGHTS", "SYSTEM"];

export function Sidebar({ activeId, onSelect }: { activeId: string; onSelect: (id: string) => void }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const itemsBySection = SECTION_ORDER.map((section) => ({
    section,
    items: dashboardData.nav.filter((n) => n.section === section),
  }));

  return (
    <group position={[SIDEBAR_X, 0, 0]}>
      {/* Sidebar slab */}
      <mesh
        castShadow
        receiveShadow
        geometry={new RoundedBoxGeometry(SIDEBAR_W, SIDEBAR_H, SIDEBAR_D, 0.06, 4)}
        material={new THREE.MeshPhysicalMaterial({
          color: "#ffffff",
          metalness: 0,
          roughness: 0.28,
          clearcoat: 0.85,
          clearcoatRoughness: 0.1,
          transparent: true,
          opacity: 0.92,
        })}
      />

      {/* Logo header */}
      <group position={[0, SIDEBAR_H / 2 - 1.1, 0.16]}>
        <mesh
          geometry={new RoundedBoxGeometry(0.7, 0.7, 0.06, 0.12, 4)}
          material={new THREE.MeshPhysicalMaterial({
            color: ELECTRIC_BLUE,
            metalness: 0.1,
            roughness: 0.25,
            clearcoat: 1,
            clearcoatRoughness: 0.1,
            emissive: ELECTRIC_BLUE,
            emissiveIntensity: 0.15,
          })}
        />
        <Html
          as="div"
          center
          distanceFactor={5.5}
          style={{
            pointerEvents: "none",
            marginTop: 10,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 2,
          }}
        >
          <div style={{ fontSize: 17, fontWeight: 800, color: "#0f172a" }}>
            {dashboardData.appName}
          </div>
          <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: 0.14, color: "#64748b", textTransform: "uppercase" }}>
            {dashboardData.appSubtitle}
          </div>
        </Html>
      </group>

      {/* Sections + nav buttons */}
      {itemsBySection.map(({ section, items }, si) => {
        const sectionY =
          SIDEBAR_H / 2 - 1.9 - si * 1.75 - (items.length * (ITEM_H + ITEM_GAP)) / 2;
        return (
          <group key={section}>
            <SectionHeader title={section} y={sectionY - 0.35} />
            {items.map((item, ii) => {
              const isActive = item.id === activeId;
              const itemY =
                sectionY + ii * (ITEM_H + ITEM_GAP) + ITEM_H / 2;
              return (
                <NavButton
                  key={item.id}
                  item={item}
                  active={isActive}
                  hovered={hoveredId === item.id}
                  y={itemY}
                  onClick={() => {
                    setHoveredId(null);
                    onSelect(item.id);
                  }}
                  baseColor={ELECTRIC_BLUE}
                />
              );
            })}
          </group>
        );
      })}

      {/* Footer profile card */}
      <group position={[0, -SIDEBAR_H / 2 + 1.6, 0.16]}>
        <mesh
          castShadow
          receiveShadow
          geometry={new RoundedBoxGeometry(SIDEBAR_W - 0.5, 2.6, 0.08, 0.08, 4)}
          material={new THREE.MeshPhysicalMaterial({
            color: "#f8fafc",
            metalness: 0,
            roughness: 0.35,
            transparent: true,
            opacity: 0.85,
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
            alignItems: "center",
            gap: 6,
            fontFamily:
              '"Inter", system-ui, -apple-system, "Segoe UI", sans-serif',
          }}
        >
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: "50%",
              background: ELECTRIC_BLUE,
              color: "#fff",
              display: "grid",
              placeItems: "center",
              fontWeight: 800,
              fontSize: 15,
              boxShadow: `0 0 14px ${ELECTRIC_BLUE}66`,
            }}
          >
            {dashboardData.user.avatar}
          </div>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>
            {dashboardData.user.email}
          </div>
          <div style={{ fontSize: 9.5, color: "#64748b" }}>
            {dashboardData.user.status}
          </div>
        </Html>
      </group>

      {/* Sign out button */}
      <group position={[0, -SIDEBAR_H / 2 + 0.55, 0]} onClick={() => {}} cursor="pointer">
        <mesh
          castShadow
          geometry={new RoundedBoxGeometry(SIDEBAR_W - 0.9, 0.5, CARD_DEPTH, 0.1, 4)}
          material={new THREE.MeshPhysicalMaterial({
            color: "#f1f5f9",
            metalness: 0,
            roughness: 0.4,
          })}
        />
        <Html as="div" center distanceFactor={5.5} style={{ pointerEvents: "none", fontSize: 12, fontWeight: 600, color: "#334155", display: "flex", alignItems: "center", gap: 0.4, fontFamily: '"Inter", sans-serif' }}>
          <LogOut size={14} strokeWidth={2} color="#334155" />
          Sign out
        </Html>
      </group>
    </group>
  );
}

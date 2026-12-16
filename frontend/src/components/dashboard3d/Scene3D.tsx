import React, { useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, ContactShadows, Html, environment } from "@react-three/drei";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { dashboardData } from "./data";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { KPIStrip } from "./KPIs";
import { ContentGrid } from "./Content";

const CENTER_X = 1.2;

interface Scene3DProps {}

interface MouseState {
  x: number;
  y: number;
}

export function Scene3D() {
  const [activeId, setActiveId] = useState<string>("dashboard");
  const [kpiActiveId, setKpiActiveId] = useState<string | null>("spend");
  const [gaugeVisible, setGaugeVisible] = useState(false);
  const [refreshTime, setRefreshTime] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const mouseRef = useRef<MouseState>({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.Camera>(null);

  const { camera } = useThree();
  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  const handleKpiClick = useCallback((id: string) => {
    setKpiActiveId(id);
  }, []);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setRefreshTime(0);
    // Run a 1.4s refresh wave across KPI cards
    const start = performance.now();
    const frame = () => {
      const t = (performance.now() - start) / 1000;
      if (t < 1.4) {
        setRefreshTime(t * 3.2);
        requestAnimationFrame(frame);
      } else {
        setRefreshTime(0);
        setRefreshing(false);
      }
    };
    requestAnimationFrame(frame);
  }, []);

  const resetView = useCallback(() => {
    const camera = cameraRef.current;
    if (!camera) return;
    camera.position.set(7, 5, 13);
    camera.lookAt(CENTER_X, 0, 0);
  }, []);

  // Reset view on 'R' key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "r") resetView();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [resetView]);

  // Track mouse for tilt
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      mouseRef.current = { x: nx * 5, y: ny * 4 };
    };
    canvasRef.current?.addEventListener?.("pointermove", onMove);
    window.addEventListener("pointermove", onMove);
    return () => {
      canvasRef.current?.removeEventListener?.("pointermove", onMove);
      window.removeEventListener("pointermove", onMove);
    };
  }, []);

  return (
    <div ref={canvasRef} className="w-full h-full bg-[#f4f6f9]">
      <Canvas
        shadows
        camera={{ position: [7, 5, 13], fov: 45 }}
        gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      >
        <color attach="background" args={["#f4f6f9"]} />
        <fog args={[55, 110, "#f4f6f9"]} />

        {/* Lighting: soft three-point studio */}
        <ambientLight intensity={0.4} color="#ffffff" />
        <directionalLight
          position={[10, 18, 8]}
          intensity={0.85}
          color="#ffffff"
          castShadow
          shadow-map-size-width={2048}
          shadow-map-size-height={2048}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
        />
        <directionalLight
          position={[-8, 10, -6]}
          intensity={0.35}
          color="#e2e8f0"
        />
        <hemisphereLight position={[0, 1, 0]} intensity={0.25} color="#ffffff" groundColor="#cbd5e1" />

        {/* Procedural environment for specular highlights on bevels */}
        <environment
          preset="default"
          groundOcclusionIntensity={0}
          groundOcclusionBias={0}
        />

        {/* Soft contact shadows */}
        <ContactShadows
          opacity={0.55}
          scale={10}
          blur={2}
          far={4.5}
        />

        <OrbitControls
          makeDefault
          enableDamping
          enablePan={false}
          minDistance={8}
          maxDistance={42}
          minPolarAngle={0.2}
          maxPolarAngle={1.42}
          rotateSpeed={0.7}
        />

        <group>
          <Sidebar activeId={activeId} onSelect={setActiveId} />
          <Header onRefresh={handleRefresh} />
          <KPIStrip
            kpis={dashboardData.kpis}
            activeId={kpiActiveId}
            waveTime={refreshTime}
            mouse={mouseRef.current}
            onKpiClick={handleKpiClick}
          />
          <ContentGrid
            modules={dashboardData.modules}
            mouse={mouseRef.current}
            toggleGauge={() => setGaugeVisible((v) => !v)}
            gaugeVisible={gaugeVisible}
          />
        </group>

        {/* Hotkey hint */}
        <Html as="div" center distanceFactor={3} style={{ pointerEvents: "none", bottom: 16, fontSize: 10, color: "#64748b", fontFamily: '"Inter", sans-serif', fontWeight: 500 }}>
          Press <b>R</b> to reset view
        </Html>
      </Canvas>
    </div>
  );
}

export default Scene3D;

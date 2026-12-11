import React, { Suspense } from 'react';
import { AbsoluteFill, useCurrentFrame, spring, useVideoConfig, Audio, staticFile } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useGLTF } from '@react-three/drei';

const Model3D: React.FC<{
  file: string;
  scale?: number;
  position?: [number, number, number];
  rotationY?: number;
  fallbackColor?: string;
}> = ({ file, scale = 1, position = undefined, rotationY = 0, fallbackColor = '#3B82F6' }) => {



  try {
    const { scene } = useGLTF(staticFile(file));
    return <primitive object={scene.clone()} scale={scale} position={position} rotation={[0, rotationY, 0]} />;
  } catch {
    return (
      <group position={position} rotation={[0, rotationY, 0]}>
        <mesh position={[0, 0.35, 0]}>
          <boxGeometry args={[1.4, 0.5, 2.8]} />
          <meshStandardMaterial color={fallbackColor} />
        </mesh>
        <mesh position={[0, 0.75, -0.2]}>
          <boxGeometry args={[1.2, 0.4, 1.4]} />
          <meshStandardMaterial color="#1E293B" />
        </mesh>
      </group>
    );
  }
};

const LowPolyTree: React.FC<{ position: [number, number, number] }> = ({ position }) => (
  <group position={position}>
    <mesh position={[0, 0.5, 0]}>
      <cylinderGeometry args={[0.15, 0.2, 1, 8]} />
      <meshStandardMaterial color="#78350F" />
    </mesh>
    <mesh position={[0, 1.5, 0]}>
      <coneGeometry args={[0.9, 1.8, 8]} />
      <meshStandardMaterial color="#15803D" />
    </mesh>
    <mesh position={[0, 2.3, 0]}>
      <coneGeometry args={[0.65, 1.4, 8]} />
      <meshStandardMaterial color="#22C55E" />
    </mesh>
  </group>
);

export const MyComposition: React.FC<{
  title?: string;
  car1Name?: string;
  car2Name?: string;
  car1Hp?: number;
  car2Hp?: number;
  subtitles?: string[];
}> = ({
  title = 'K20 Turbo Swap vs Hellcat',
  car1Name = 'Custom Build',
  car2Name = 'Dodge Hellcat',
  car1Hp = 850,
  car2Hp = 707,
  subtitles = [
    'In the garage: Crank the boost to 30 PSI!',
    'Drop the built engine onto the drag strip!',
    'Green light: Full throttle overtake!',
  ],
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const third = Math.floor(durationInFrames / 3);
  const subIndex = Math.min(subtitles.length - 1, Math.floor(frame / third));

  const engineDropY = spring({
    frame: Math.max(0, frame - third),
    fps,
    from: 4.5,
    to: 0.7,
    config: { damping: 12 },
  });

  const raceProgress = Math.max(0, frame - third * 2) / third;
  const car1Z = -4 + raceProgress * 13;
  const car2Z = -4 + raceProgress * 8.5;
  const currentCar1Hp = frame < third ? Math.round(150 + (frame / third) * (car1Hp - 150)) : car1Hp;

  return (
    <AbsoluteFill style={{ backgroundColor: '#7DD3FC', fontFamily: 'sans-serif' }}>
      <Audio src={staticFile('voice.mp3')} />

      <div
        style={{
          position: 'absolute',
          top: 45,
          left: 35,
          right: 35,
          zIndex: 10,
          backgroundColor: 'rgba(15, 23, 42, 0.9)',
          padding: 25,
          borderRadius: 24,
          color: 'white',
          boxShadow: '0 10px 30px rgba(0,0,0,0.4)',
        }}
      >
        <div style={{ fontSize: 36, fontWeight: 'bold', textAlign: 'center', color: '#FBBF24', marginBottom: 18 }}>
          {title}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 28, fontWeight: 'bold' }}>
          <span style={{ color: '#F87171' }}>{car2Name}: {car2Hp} HP</span>
          <span style={{ color: '#34D399' }}>{car1Name}: {currentCar1Hp} HP</span>
        </div>
      </div>

      <ThreeCanvas width={width} height={height} camera={{ position: [0, 4.5, 9], fov: 45 }}>
        <ambientLight intensity={0.9} />
        <directionalLight position={[6, 12, 8]} intensity={1.4} />
        <Suspense fallback={null}>
          {frame < third && (
            <group>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
                <planeGeometry args={[20, 20]} />
                <meshStandardMaterial color="#334155" />
              </mesh>
              <Model3D file="engine.glb" scale={1.4} position={[0, 0.6, 0]} rotationY={frame * 0.06} fallbackColor="#F59E0B" />
            </group>
          )}

          {frame >= third && frame < third * 2 && (
            <group>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
                <planeGeometry args={[40, 50]} />
                <meshStandardMaterial color="#4ADE80" />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
                <planeGeometry args={[8, 50]} />
                <meshStandardMaterial color="#1E293B" />
              </mesh>
              <LowPolyTree position={[-6, 0, -3]} />
              <LowPolyTree position={[6, 0, -2]} />
              <LowPolyTree position={[-6.5, 0, 3]} />
              <LowPolyTree position={[6.5, 0, 4]} />

              <Model3D file="car1.glb" scale={1} position={[-1.6, 0, 0]} fallbackColor="#3B82F6" />
              <Model3D file="car2.glb" scale={1} position={[1.6, 0, 0]} fallbackColor="#EF4444" />
              <Model3D file="engine.glb" scale={0.7} position={[-1.6, engineDropY, 0.5]} fallbackColor="#F59E0B" />
            </group>
          )}

          {frame >= third * 2 && (
            <group>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
                <planeGeometry args={[40, 50]} />
                <meshStandardMaterial color="#4ADE80" />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
                <planeGeometry args={[8, 50]} />
                <meshStandardMaterial color="#1E293B" />
              </mesh>
              <LowPolyTree position={[-6, 0, -3]} />
              <LowPolyTree position={[6, 0, -2]} />
              <LowPolyTree position={[-6.5, 0, 3]} />
              <LowPolyTree position={[6.5, 0, 4]} />

              <Model3D file="car1.glb" scale={1} position={[-1.6, 0, car1Z]} fallbackColor="#3B82F6" />
              <Model3D file="car2.glb" scale={1} position={[1.6, 0, car2Z]} fallbackColor="#EF4444" />
            </group>
          )}
        </Suspense>
      </ThreeCanvas>

      <div
        style={{
          position: 'absolute',
          bottom: 110,
          left: 40,
          right: 40,
          zIndex: 10,
          backgroundColor: 'rgba(0, 0, 0, 0.85)',
          color: 'white',
          padding: 28,
          borderRadius: 22,
          fontSize: 40,
          fontWeight: 'bold',
          textAlign: 'center',
        }}
      >
        {subtitles[subIndex]}
      </div>
    </AbsoluteFill>
  );
};

import React, { useMemo } from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig, interpolate, spring } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useGLTF, ContactShadows, Center } from '@react-three/drei';
import { useThree } from '@react-three/fiber';

class ModelErrorBoundary extends React.Component<any, { hasError: boolean }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

function CarOrEngineModel({ file, position, targetSize = 2.2, rotation = [0, 0, 0] }: any) {
  const { scene } = useGLTF(staticFile(file));
  const cloned = useMemo(() => scene.clone(), [scene]);
  return (
    <group position={position} rotation={rotation}>
      <Center top>
        <primitive object={cloned} scale={targetSize} />
      </Center>
    </group>
  );
}

function SafeModel(props: any) {
  const fallbackMesh = props.fallback || (
    <group position={props.position} rotation={props.rotation}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.9, 0.65, 4.4]} />
        <meshStandardMaterial color={props.fallbackColor || '#0284c7'} metalness={0.75} roughness={0.2} />
      </mesh>
    </group>
  );
  return (
    <ModelErrorBoundary fallback={fallbackMesh}>
      <CarOrEngineModel {...props} />
    </ModelErrorBoundary>
  );
}

function SceneDirectorCamera({ frame, sceneIndex }: { frame: number; sceneIndex: number }) {
  const { camera } = useThree();
  if (sceneIndex === 0) {
    // Scene 1: Engine Showcase Orbit
    const angle = frame * 0.02;
    camera.position.set(Math.sin(angle) * 4.8, 2.2, Math.cos(angle) * 4.8);
    camera.lookAt(0, 1.0, 0);
  } else if (sceneIndex === 1) {
    // Scene 2: Hero Shot Car 1
    const local = frame - 300;
    camera.position.set(-4.5 + local * 0.008, 1.8, 4.5);
    camera.lookAt(-2.2, 0.9, 0);
  } else if (sceneIndex === 2) {
    // Scene 3: Hero Shot Car 2
    const local = frame - 600;
    camera.position.set(4.5 - local * 0.008, 1.8, 4.5);
    camera.lookAt(2.2, 0.9, 0);
  } else {
    // Scene 4: Intense Drag Race Camera
    const shakeX = Math.sin(frame * 1.2) * 0.02;
    const shakeY = Math.cos(frame * 1.5) * 0.015;
    camera.position.set(shakeX, 2.3 + shakeY, 8.2);
    camera.lookAt(0, 0.8, -5);
  }
  return null;
}

function FallbackTrack({ speedOffset }: { speedOffset: number }) {
  const segments = [-60, -45, -30, -15, 0, 15, 30];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -15]}>
        <planeGeometry args={[14, 180]} />
        <meshStandardMaterial color="#2b303a" roughness={0.8} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -15]}>
        <planeGeometry args={[90, 180]} />
        <meshStandardMaterial color="#2e5a27" roughness={0.95} />
      </mesh>
      {segments.map((z, i) => {
        const zPos = ((z + speedOffset) % 90) - 60;
        return (
          <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, zPos]}>
            <planeGeometry args={[0.25, 5.5]} />
            <meshBasicMaterial color="#facc15" />
          </mesh>
        );
      })}
    </group>
  );
}

export const MyComposition: React.FC<any> = ({
  car1Name = 'NISSAN GT-R',
  car2Name = 'PORSCHE 911',
  car1Hp = 1050,
  car2Hp = 890,
  scenes = [
    { subtitle: 'Forged twin-turbo engine upgrade!' },
    { subtitle: 'AWD Godzilla ready for launch.' },
    { subtitle: 'German precision enters the strip.' },
    { subtitle: 'Full throttle! Who takes the crown?' },
  ],
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  // 4 scenes x 300 frames = 1200 frames (40s at 30fps)
  const sceneIndex = Math.min(3, Math.floor(frame / 300));
  const introPop = spring({ frame, fps, config: { damping: 12, stiffness: 90 } });

  const raceProgress = interpolate(frame, [900, 1200], [0, 65], { extrapolateLeft: 'clamp' });
  const car1Z = sceneIndex === 3 ? (car1Hp >= car2Hp ? 1.5 - raceProgress * 0.25 : 1.5 - raceProgress * 0.16) : 0;
  const car2Z = sceneIndex === 3 ? (car2Hp > car1Hp ? 1.5 - raceProgress * 0.25 : 1.5 - raceProgress * 0.16) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: '#7dd3fc', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <Audio src={staticFile('voice.mp3')} />

      <ThreeCanvas width={width} height={height} camera={{ position: [0, 2.5, 7], fov: 42 }}>
        <color attach="background" args={['#7dd3fc']} />
        <fog attach="fog" args={['#bae6fd', 30, 100]} />
        <hemisphereLight args={['#ffffff', '#475569', 1.8]} />
        <ambientLight intensity={1.1} />
        <directionalLight position={[12, 24, 15]} intensity={3.5} color="#fffbeb" />

        <SceneDirectorCamera frame={frame} sceneIndex={sceneIndex} />

        {/* Scene 0: Engine Showcase */}
        <group visible={sceneIndex === 0}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
            <circleGeometry args={[9, 64]} />
            <meshStandardMaterial color="#e2e8f0" metalness={0.3} roughness={0.35} />
          </mesh>
          <SafeModel file="engine.glb" position={[0, 0.2, 0]} targetSize={1.5 * introPop} rotation={[0, frame * 0.015, 0]} fallbackColor="#dc2626" />
          <ContactShadows position={[0, 0.01, 0]} opacity={0.45} scale={12} blur={2.0} />
        </group>

        {/* Scenes 1, 2, 3: 3D Track + Cars */}
        <group visible={sceneIndex > 0}>
          <SafeModel
            file="track.glb"
            position={[0, -0.05, -15 + (sceneIndex === 3 ? (raceProgress * 1.5) % 30 : 0)]}
            targetSize={16}
            fallback={<FallbackTrack speedOffset={raceProgress * 3.8} />}
          />
          <SafeModel file="car1.glb" position={[-2.2, 0, car1Z]} targetSize={1.6} rotation={[0, Math.PI, 0]} fallbackColor="#0284c7" />
          <SafeModel file="car2.glb" position={[2.2, 0, car2Z]} targetSize={1.6} rotation={[0, Math.PI, 0]} fallbackColor="#dc2626" />
        </group>
      </ThreeCanvas>

      {/* HUD */}
      <div style={{ position: 'absolute', top: 65, width: '100%', display: 'flex', justifyContent: 'space-between', padding: '0 32px', boxSizing: 'border-box' }}>
        <div style={{ background: 'rgba(15, 23, 42, 0.92)', borderLeft: '6px solid #0284c7', borderRadius: 14, padding: '14px 24px' }}>
          <div style={{ color: '#38bdf8', fontSize: 20, fontWeight: 800 }}>{car1Name}</div>
          <div style={{ color: '#ffffff', fontSize: 38, fontWeight: 900 }}>{car1Hp} <span style={{ fontSize: 20, color: '#94a3b8' }}>HP</span></div>
        </div>
        <div style={{ background: 'rgba(15, 23, 42, 0.92)', borderRight: '6px solid #dc2626', borderRadius: 14, padding: '14px 24px', textAlign: 'right' }}>
          <div style={{ color: '#f87171', fontSize: 20, fontWeight: 800 }}>{car2Name}</div>
          <div style={{ color: '#ffffff', fontSize: 38, fontWeight: 900 }}>{car2Hp} <span style={{ fontSize: 20, color: '#94a3b8' }}>HP</span></div>
        </div>
      </div>

      {/* Scene Subtitles */}
      <div style={{ position: 'absolute', bottom: 150, width: '100%', textAlign: 'center', padding: '0 32px', boxSizing: 'border-box' }}>
        <div style={{
          display: 'inline-block',
          background: 'rgba(15, 23, 42, 0.92)',
          border: '2px solid rgba(255, 255, 255, 0.35)',
          color: '#ffffff',
          fontSize: 40,
          fontWeight: 900,
          padding: '16px 32px',
          borderRadius: 20,
          textTransform: 'uppercase',
        }}>
          {scenes[sceneIndex]?.subtitle}
        </div>
      </div>
    </AbsoluteFill>
  );
};

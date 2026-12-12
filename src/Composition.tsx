import React, { useMemo } from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig, interpolate, spring } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useGLTF, ContactShadows, Sparkles, Center } from '@react-three/drei';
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
  const fallbackMesh = (
    <group position={props.position} rotation={props.rotation}>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.9, 0.65, 4.4]} />
        <meshStandardMaterial color={props.fallbackColor || '#00f0ff'} metalness={0.85} roughness={0.15} />
      </mesh>
      <mesh position={[0, 1.05, -0.3]}>
        <boxGeometry args={[1.55, 0.48, 2.1]} />
        <meshStandardMaterial color="#0b0d12" metalness={0.95} roughness={0.05} />
      </mesh>
    </group>
  );
  return (
    <ModelErrorBoundary fallback={fallbackMesh}>
      <CarOrEngineModel {...props} />
    </ModelErrorBoundary>
  );
}

function CinematicCamera({ frame }: { frame: number }) {
  const { camera } = useThree();
  if (frame < 150) {
    const angle = frame * 0.025;
    camera.position.set(Math.sin(angle) * 5.2, 2.3, Math.cos(angle) * 5.2);
    camera.lookAt(0, 1.0, 0);
  } else {
    const shakeX = Math.sin(frame * 1.2) * 0.03;
    const shakeY = Math.cos(frame * 1.5) * 0.02;
    const camZ = interpolate(frame, [150, 260, 450], [9.5, 6.8, 7.6], { extrapolateRight: 'clamp' });
    camera.position.set(shakeX, 2.1 + shakeY, camZ);
    camera.lookAt(0, 0.8, -4);
  }
  return null;
}

function NeonHighway({ speedOffset }: { speedOffset: number }) {
  const gates = [-60, -45, -30, -15, 0, 15, 30];
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -15]}>
        <planeGeometry args={[28, 180]} />
        <meshStandardMaterial color="#090c14" metalness={0.85} roughness={0.18} />
      </mesh>
      {gates.map((z, i) => {
        const zPos = ((z + speedOffset) % 90) - 60;
        return (
          <group key={i} position={[0, 0, zPos]}>
            <mesh position={[-6.0, 3.0, 0]}>
              <boxGeometry args={[0.14, 6.0, 0.14]} />
              <meshBasicMaterial color="#00f0ff" />
            </mesh>
            <mesh position={[6.0, 3.0, 0]}>
              <boxGeometry args={[0.14, 6.0, 0.14]} />
              <meshBasicMaterial color="#ff1e56" />
            </mesh>
            <mesh position={[0, 6.0, 0]}>
              <boxGeometry args={[12.2, 0.12, 0.12]} />
              <meshBasicMaterial color={i % 2 === 0 ? '#00f0ff' : '#ff1e56'} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export const MyComposition: React.FC<any> = ({
  car1Name = 'SUPRA MK4',
  car2Name = 'MUSTANG GT',
  car1Hp = 980,
  car2Hp = 820,
  subtitles = ['Twin-turbo build unleashed.', 'Over 980 horsepower on wet asphalt.', 'Who takes the crown tonight?'],
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  const introPop = spring({ frame, fps, config: { damping: 12, stiffness: 90 } });
  const raceProgress = interpolate(frame, [150, 450], [0, 55], { extrapolateLeft: 'clamp' });
  const car1Z = car1Hp >= car2Hp ? 1.5 - raceProgress * 0.22 : 1.5 - raceProgress * 0.14;
  const car2Z = car2Hp > car1Hp ? 1.5 - raceProgress * 0.22 : 1.5 - raceProgress * 0.14;

  const subIndex = Math.min(subtitles.length - 1, Math.floor((frame / 450) * subtitles.length));

  return (
    <AbsoluteFill style={{ backgroundColor: '#030508', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
      <Audio src={staticFile('voice.mp3')} />

      <ThreeCanvas width={width} height={height} camera={{ position: [0, 2.5, 7], fov: 40 }}>
        <color attach="background" args={['#030508']} />
        <fog attach="fog" args={['#030508', 14, 65]} />
        <hemisphereLight args={['#00f0ff', '#ff1e56', 1.4]} />
        <ambientLight intensity={0.9} />
        <directionalLight position={[8, 15, 10]} intensity={3.0} color="#ffffff" />
        <directionalLight position={[-8, 10, -10]} intensity={2.0} color="#00f0ff" />
        <pointLight position={[-5, 4, 2]} intensity={8} distance={20} color="#00f0ff" />
        <pointLight position={[5, 4, 2]} intensity={8} distance={20} color="#ff1e56" />
        <Sparkles count={80} scale={[14, 8, 30]} size={3.5} speed={2.5} color="#00f0ff" />

        <CinematicCamera frame={frame} />

        <Sequence from={0} durationInFrames={150}>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
            <circleGeometry args={[7, 64]} />
            <meshStandardMaterial color="#0b0e14" metalness={0.85} roughness={0.18} />
          </mesh>
          <SafeModel file="engine.glb" position={[0, 0.2, 0]} targetSize={1.4 * introPop} rotation={[0, frame * 0.015, 0]} fallbackColor="#ff1e56" />
          <ContactShadows position={[0, 0.01, 0]} opacity={0.8} scale={12} blur={1.8} />
        </Sequence>

        <Sequence from={150} durationInFrames={300}>
          <NeonHighway speedOffset={raceProgress * 4.5} />
          <SafeModel file="car1.glb" position={[-2.2, 0, car1Z]} targetSize={1.5} rotation={[0, Math.PI, 0]} fallbackColor="#00f0ff" />
          <SafeModel file="car2.glb" position={[2.2, 0, car2Z]} targetSize={1.5} rotation={[0, Math.PI, 0]} fallbackColor="#ff1e56" />
        </Sequence>
      </ThreeCanvas>

      {/* Pro Racing Telemetry HUD */}
      <div style={{ position: 'absolute', top: 65, width: '100%', display: 'flex', justifyContent: 'space-between', padding: '0 32px', boxSizing: 'border-box' }}>
        <div style={{ background: 'linear-gradient(135deg, rgba(0,25,40,0.92), rgba(0,10,20,0.95))', borderLeft: '6px solid #00f0ff', borderRadius: 14, padding: '14px 24px', boxShadow: '0 8px 30px rgba(0,240,255,0.35)' }}>
          <div style={{ color: '#00f0ff', fontSize: 20, fontWeight: 800, letterSpacing: 1.5 }}>{car1Name}</div>
          <div style={{ color: '#ffffff', fontSize: 38, fontWeight: 900 }}>{car1Hp} <span style={{ fontSize: 20, color: '#8be9fd' }}>HP</span></div>
        </div>
        <div style={{ background: 'linear-gradient(135deg, rgba(40,0,18,0.92), rgba(20,0,8,0.95))', borderRight: '6px solid #ff1e56', borderRadius: 14, padding: '14px 24px', textAlign: 'right', boxShadow: '0 8px 30px rgba(255,30,86,0.35)' }}>
          <div style={{ color: '#ff1e56', fontSize: 20, fontWeight: 800, letterSpacing: 1.5 }}>{car2Name}</div>
          <div style={{ color: '#ffffff', fontSize: 38, fontWeight: 900 }}>{car2Hp} <span style={{ fontSize: 20, color: '#ff79c6' }}>HP</span></div>
        </div>
      </div>

      {/* Cinema Subtitles */}
      <div style={{ position: 'absolute', bottom: 150, width: '100%', textAlign: 'center', padding: '0 32px', boxSizing: 'border-box' }}>
        <div style={{
          display: 'inline-block',
          background: 'rgba(5, 8, 14, 0.88)',
          border: '2px solid rgba(0, 240, 255, 0.45)',
          color: '#ffffff',
          fontSize: 42,
          fontWeight: 900,
          padding: '16px 32px',
          borderRadius: 20,
          textTransform: 'uppercase',
          letterSpacing: 1.2,
          textShadow: '0 2px 12px rgba(0,240,255,0.6)',
          boxShadow: '0 12px 35px rgba(0,0,0,0.9)',
        }}>
          {subtitles[subIndex]}
        </div>
      </div>
    </AbsoluteFill>
  );
};


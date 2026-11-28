import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface PionyxCinemaCanvasProps {
  /** Shared mutable ref holding current intro timeline time in seconds (0..30) */
  timeSecRef: React.MutableRefObject<number>;
  /** Shared mutable ref indicating whether playback is currently running */
  isPlayingRef: React.MutableRefObject<boolean>;
  /** Optional callback reporting active render engine mode for diagnostics/testing */
  onEngineReady?: (mode: 'webgl-3d' | 'canvas-2d-fallback') => void;
}

// Reusable scratch vectors allocated once (zero GC inside animation loop)
const _camPos = new THREE.Vector3();
const _camTarget = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();

interface HubCoord {
  name: string;
  lat: number;
  lon: number;
}

const GLOBAL_HUBS: HubCoord[] = [
  { name: 'Mumbai', lat: 19.07, lon: 72.87 },
  { name: 'Delhi', lat: 28.61, lon: 77.21 },
  { name: 'Bengaluru', lat: 12.97, lon: 77.59 },
  { name: 'Dubai', lat: 25.2, lon: 55.27 },
  { name: 'Singapore', lat: 1.35, lon: 103.82 },
  { name: 'Tokyo', lat: 35.68, lon: 139.69 },
  { name: 'Seoul', lat: 37.56, lon: 126.97 },
  { name: 'Sydney', lat: -33.86, lon: 151.21 },
  { name: 'London', lat: 51.5, lon: -0.12 },
  { name: 'Frankfurt', lat: 50.11, lon: 8.68 },
  { name: 'Istanbul', lat: 41.01, lon: 28.97 },
  { name: 'Nairobi', lat: -1.29, lon: 36.82 },
  { name: 'Lagos', lat: 6.52, lon: 3.38 },
  { name: 'Johannesburg', lat: -26.2, lon: 28.04 },
  { name: 'New York', lat: 40.71, lon: -74.0 },
  { name: 'San Francisco', lat: 37.77, lon: -122.41 },
  { name: 'Toronto', lat: 43.65, lon: -79.38 },
  { name: 'Sao Paulo', lat: -23.55, lon: -46.63 },
];

const TRADE_ROUTES: [number, number][] = [
  [0, 3], [0, 4], [0, 8], [1, 5], [1, 9], [2, 4], [2, 7], [3, 8],
  [3, 10], [3, 11], [4, 5], [4, 6], [4, 7], [5, 15], [6, 15], [8, 14],
  [8, 9], [9, 10], [9, 12], [11, 13], [12, 17], [14, 15], [14, 16], [14, 17],
];

function latLonToVec3(lat: number, lon: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon + 180);
  out.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Generates procedural high-contrast Earth albedo, golden city-lights emissive,
 * and ocean roughness textures using HTML5 2D Canvas (zero external 404 assets).
 */
function createProceduralEarthTextures(maxAnisotropy: number) {
  const w = 1024;
  const h = 512;

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext('2d')!;

  const emissiveCanvas = document.createElement('canvas');
  emissiveCanvas.width = w;
  emissiveCanvas.height = h;
  const eCtx = emissiveCanvas.getContext('2d')!;

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext('2d')!;

  // Deep royal-indigo obsidian ocean gradient
  const oceanGrad = aCtx.createLinearGradient(0, 0, 0, h);
  oceanGrad.addColorStop(0, '#070515');
  oceanGrad.addColorStop(0.5, '#0c0824');
  oceanGrad.addColorStop(1, '#060412');
  aCtx.fillStyle = oceanGrad;
  aCtx.fillRect(0, 0, w, h);

  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  // Smooth specular ocean (darker = shinier roughness)
  rCtx.fillStyle = '#484848';
  rCtx.fillRect(0, 0, w, h);

  // Subtle futuristic lat/lon meridian grid over oceans
  aCtx.strokeStyle = 'rgba(139, 92, 246, 0.14)';
  aCtx.lineWidth = 1;
  for (let x = 0; x <= w; x += w / 24) {
    aCtx.beginPath();
    aCtx.moveTo(x, 0);
    aCtx.lineTo(x, h);
    aCtx.stroke();
  }
  for (let y = 0; y <= h; y += h / 12) {
    aCtx.beginPath();
    aCtx.moveTo(0, y);
    aCtx.lineTo(w, y);
    aCtx.stroke();
  }

  // Stylized continent silhouettes mapped to equirectangular (lon -180..180, lat 90..-90)
  const continents: Array<[number, number][]> = [
    // North America
    [[-165, 65], [-130, 70], [-95, 68], [-62, 52], [-75, 32], [-83, 24], [-98, 22], [-108, 20], [-122, 36], [-138, 56]],
    // South America
    [[-80, 10], [-60, 8], [-36, -6], [-42, -24], [-58, -38], [-68, -54], [-74, -42], [-78, -12]],
    // Europe
    [[-10, 38], [5, 44], [15, 55], [30, 68], [55, 68], [50, 50], [32, 42], [12, 41], [-5, 36]],
    // Africa
    [[-16, 15], [10, 34], [32, 31], [48, 12], [40, -12], [30, -33], [18, -34], [10, -8], [-8, 6]],
    // Asia & India
    [[38, 42], [60, 68], [125, 70], [160, 62], [142, 42], [122, 24], [104, 10], [92, 21], [78, 8], [68, 23], [52, 24], [42, 34]],
    // Australia
    [[114, -22], [134, -12], [152, -24], [148, -38], [126, -34], [114, -30]],
    // Greenland
    [[-52, 62], [-22, 72], [-30, 82], [-58, 78]],
  ];

  const lonToX = (lon: number) => ((lon + 180) / 360) * w;
  const latToY = (lat: number) => ((90 - lat) / 180) * h;

  const drawContinent = (ctx: CanvasRenderingContext2D, pts: [number, number][]) => {
    ctx.beginPath();
    const len = pts.length;
    for (let i = 0; i < len; i += 1) {
      const curr = pts[i];
      const next = pts[(i + 1) % len];
      const cx = lonToX(curr[0]);
      const cy = latToY(curr[1]);
      const mx = (cx + lonToX(next[0])) * 0.5;
      const my = (cy + latToY(next[1])) * 0.5;
      if (i === 0) {
        const prev = pts[len - 1];
        ctx.moveTo((lonToX(prev[0]) + cx) * 0.5, (latToY(prev[1]) + cy) * 0.5);
      }
      ctx.quadraticCurveTo(cx, cy, mx, my);
    }
    ctx.closePath();
  };

  for (const poly of continents) {
    // Albedo landmasses in deep royal indigo with subtle golden shoreline rim
    drawContinent(aCtx, poly);
    aCtx.fillStyle = '#1f163b';
    aCtx.fill();
    aCtx.strokeStyle = 'rgba(246, 202, 101, 0.55)';
    aCtx.lineWidth = 2.0;
    aCtx.stroke();

    // Matte landmasses on roughness map
    drawContinent(rCtx, poly);
    rCtx.fillStyle = '#c4c4c4';
    rCtx.fill();

    // Soft violet-gold coastal glow on emissive map
    drawContinent(eCtx, poly);
    eCtx.strokeStyle = 'rgba(167, 139, 250, 0.42)';
    eCtx.lineWidth = 2.2;
    eCtx.stroke();
  }

  // Glowing golden night city lights clustered around global hubs
  for (const hub of GLOBAL_HUBS) {
    const cx = lonToX(hub.lon);
    const cy = latToY(hub.lat);

    const glow = eCtx.createRadialGradient(cx, cy, 1, cx, cy, 24);
    glow.addColorStop(0, 'rgba(255, 232, 156, 1)');
    glow.addColorStop(0.35, 'rgba(232, 177, 67, 0.72)');
    glow.addColorStop(1, 'rgba(232, 177, 67, 0)');
    eCtx.fillStyle = glow;
    eCtx.beginPath();
    eCtx.arc(cx, cy, 24, 0, Math.PI * 2);
    eCtx.fill();

    // Surrounding micro city speckles
    for (let i = 0; i < 16; i += 1) {
      const angle = (i * 2.39996) + hub.lat;
      const dist = 4 + ((i * 7) % 22);
      const sx = cx + Math.cos(angle) * dist;
      const sy = cy + Math.sin(angle) * dist * 0.7;
      eCtx.fillStyle = i % 3 === 0 ? 'rgba(255, 242, 195, 0.9)' : 'rgba(232, 177, 67, 0.65)';
      eCtx.fillRect(sx, sy, 1.8, 1.8);
    }
  }

  const albedoTex = new THREE.CanvasTexture(albedoCanvas);
  albedoTex.colorSpace = THREE.SRGBColorSpace;
  albedoTex.anisotropy = maxAnisotropy;

  const emissiveTex = new THREE.CanvasTexture(emissiveCanvas);
  emissiveTex.colorSpace = THREE.SRGBColorSpace;
  emissiveTex.anisotropy = maxAnisotropy;

  const roughnessTex = new THREE.CanvasTexture(roughCanvas);
  roughnessTex.anisotropy = maxAnisotropy;

  return { albedoTex, emissiveTex, roughnessTex };
}

/**
 * Generates an anamorphic golden cinema lens flare sprite texture (zero external PNG).
 */
function createLensFlareTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;

  // Radial core glow
  const core = ctx.createRadialGradient(half, half, 2, half, half, half);
  core.addColorStop(0, 'rgba(255, 250, 224, 1)');
  core.addColorStop(0.14, 'rgba(246, 202, 101, 0.9)');
  core.addColorStop(0.38, 'rgba(124, 58, 237, 0.32)');
  core.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Anamorphic horizontal golden streak
  const streak = ctx.createLinearGradient(0, half, size, half);
  streak.addColorStop(0, 'rgba(232, 177, 67, 0)');
  streak.addColorStop(0.28, 'rgba(167, 139, 250, 0.35)');
  streak.addColorStop(0.5, 'rgba(255, 245, 205, 0.95)');
  streak.addColorStop(0.72, 'rgba(167, 139, 250, 0.35)');
  streak.addColorStop(1, 'rgba(232, 177, 67, 0)');
  ctx.fillStyle = streak;
  ctx.fillRect(0, half - 5, size, 10);

  // Crisp secondary diagonal shimmer ray
  ctx.save();
  ctx.translate(half, half);
  ctx.rotate(Math.PI / 6);
  ctx.fillStyle = streak;
  ctx.globalAlpha = 0.35;
  ctx.fillRect(-half * 0.7, -2, size * 0.7, 4);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a composite, multi-part 3D beveled metallic PIONYX Monolith Emblem (THREE.Group)
 * with brushed Pi-gold outer bezel, royal obsidian body, counter-rotating gyro ring,
 * 36 instanced gold precision markers, and an extruded 3D beveled Pi symbol core.
 */
function buildPionyx3DMonument(): {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerGyroRing: THREE.Mesh;
  violetOrbitRing: THREE.Mesh;
  piCoreGroup: THREE.Group;
  disposables: { geometries: THREE.BufferGeometry[]; materials: THREE.Material[] };
} {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  // Brushed Luxury Pi-Gold PBR Material
  const brushedGoldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#F3C14B'),
    metalness: 0.96,
    roughness: 0.16,
    anisotropy: 0.85,
    clearcoat: 0.75,
    clearcoatRoughness: 0.12,
    emissive: new THREE.Color('#5A3806'),
    emissiveIntensity: 0.22,
  });
  materials.push(brushedGoldMat);

  // Bright Champagne Gold Accent Material
  const champagneGoldMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#FFF0B8'),
    metalness: 0.98,
    roughness: 0.1,
    clearcoat: 1.0,
    emissive: new THREE.Color('#B87A14'),
    emissiveIntensity: 0.35,
  });
  materials.push(champagneGoldMat);

  // Deep Royal Obsidian Matte-Satin Metal Material (distinct roughness delta >= 0.25)
  const obsidianMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#110A22'),
    metalness: 0.52,
    roughness: 0.45,
    emissive: new THREE.Color('#1E103C'),
    emissiveIntensity: 0.35,
  });
  materials.push(obsidianMat);

  // Royal Violet Luminous Accent Material
  const violetEnergyMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#8B5CF6'),
    metalness: 0.3,
    roughness: 0.2,
    emissive: new THREE.Color('#7C3AED'),
    emissiveIntensity: 1.4,
  });
  materials.push(violetEnergyMat);

  // 1. Primary Silhouette: Sculpted Royal Obsidian Shield Disc
  const coreDiscGeo = new THREE.CylinderGeometry(1.12, 1.18, 0.16, 64);
  coreDiscGeo.rotateX(Math.PI / 2);
  geometries.push(coreDiscGeo);
  const coreDisc = new THREE.Mesh(coreDiscGeo, obsidianMat);
  coreDisc.position.z = -0.06;
  group.add(coreDisc);

  // 2. Brushed-Gold Outer Chamfered Bezel Ring
  const outerRingGeo = new THREE.TorusGeometry(1.26, 0.085, 28, 96);
  geometries.push(outerRingGeo);
  const outerRing = new THREE.Mesh(outerRingGeo, brushedGoldMat);
  group.add(outerRing);

  // 3. Inner Precision Gold Bevel Trim
  const innerTrimGeo = new THREE.TorusGeometry(1.06, 0.025, 16, 80);
  geometries.push(innerTrimGeo);
  const innerTrim = new THREE.Mesh(innerTrimGeo, champagneGoldMat);
  innerTrim.position.z = 0.05;
  group.add(innerTrim);

  // 4. Counter-Rotating Gyroscopic Outer Gold Halo Ring
  const innerGyroGeo = new THREE.TorusGeometry(1.58, 0.032, 20, 100);
  geometries.push(innerGyroGeo);
  const innerGyroRing = new THREE.Mesh(innerGyroGeo, brushedGoldMat);
  innerGyroRing.rotation.x = 0.42;
  innerGyroRing.rotation.y = 0.25;
  group.add(innerGyroRing);

  // 5. Royal-Violet Energy Orbital Ring
  const violetOrbitGeo = new THREE.TorusGeometry(1.78, 0.016, 16, 100);
  geometries.push(violetOrbitGeo);
  const violetOrbitRing = new THREE.Mesh(violetOrbitGeo, violetEnergyMat);
  violetOrbitRing.rotation.x = -0.52;
  violetOrbitRing.rotation.y = -0.3;
  group.add(violetOrbitRing);

  // 6. 36 Instanced Precision Gold Bezel Markers
  const tickGeo = new THREE.BoxGeometry(0.022, 0.095, 0.045);
  geometries.push(tickGeo);
  const ticks = new THREE.InstancedMesh(tickGeo, champagneGoldMat, 36);
  for (let i = 0; i < 36; i += 1) {
    const angle = (i / 36) * Math.PI * 2;
    const isCardinal = i % 9 === 0;
    _dummyObj.position.set(Math.cos(angle) * 1.15, Math.sin(angle) * 1.15, 0.06);
    _dummyObj.rotation.set(0, 0, angle + Math.PI / 2);
    _dummyObj.scale.set(isCardinal ? 1.6 : 1, isCardinal ? 1.45 : 0.85, 1);
    _dummyObj.updateMatrix();
    ticks.setMatrixAt(i, _dummyObj.matrix);
  }
  ticks.instanceMatrix.needsUpdate = true;
  ticks.computeBoundingSphere();
  group.add(ticks);

  // 7. Sculpted 3D Extruded Beveled Pi (π) Core Emblem (multi-part architectural monolith)
  const piCoreGroup = new THREE.Group();
  piCoreGroup.position.z = 0.04;

  // Curved top crossbar of Pi
  const topBarShape = new THREE.Shape();
  topBarShape.moveTo(-0.62, 0.26);
  topBarShape.quadraticCurveTo(0, 0.44, 0.64, 0.34);
  topBarShape.lineTo(0.58, 0.17);
  topBarShape.quadraticCurveTo(0, 0.26, -0.56, 0.12);
  topBarShape.closePath();

  const extrudeSettings: THREE.ExtrudeGeometryOptions = {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.032,
    bevelSegments: 4,
    curveSegments: 24,
  };

  const topBarGeo = new THREE.ExtrudeGeometry(topBarShape, extrudeSettings);
  topBarGeo.center();
  geometries.push(topBarGeo);
  const topBarMesh = new THREE.Mesh(topBarGeo, brushedGoldMat);
  topBarMesh.position.set(0.01, 0.31, 0.05);
  piCoreGroup.add(topBarMesh);

  // Left graceful curved Pi pillar
  const leftLegShape = new THREE.Shape();
  leftLegShape.moveTo(-0.34, 0.22);
  leftLegShape.lineTo(-0.14, 0.22);
  leftLegShape.quadraticCurveTo(-0.18, -0.25, -0.34, -0.56);
  leftLegShape.lineTo(-0.52, -0.5);
  leftLegShape.quadraticCurveTo(-0.36, -0.2, -0.34, 0.22);
  leftLegShape.closePath();

  const leftLegGeo = new THREE.ExtrudeGeometry(leftLegShape, extrudeSettings);
  geometries.push(leftLegGeo);
  const leftLegMesh = new THREE.Mesh(leftLegGeo, brushedGoldMat);
  leftLegMesh.position.set(0, 0, -0.04);
  piCoreGroup.add(leftLegMesh);

  // Right architectural Pi pillar with subtle hook
  const rightLegShape = new THREE.Shape();
  rightLegShape.moveTo(0.16, 0.24);
  rightLegShape.lineTo(0.36, 0.24);
  rightLegShape.lineTo(0.34, -0.34);
  rightLegShape.quadraticCurveTo(0.35, -0.44, 0.48, -0.42);
  rightLegShape.lineTo(0.45, -0.58);
  rightLegShape.quadraticCurveTo(0.16, -0.6, 0.16, -0.32);
  rightLegShape.closePath();

  const rightLegGeo = new THREE.ExtrudeGeometry(rightLegShape, extrudeSettings);
  geometries.push(rightLegGeo);
  const rightLegMesh = new THREE.Mesh(rightLegGeo, brushedGoldMat);
  rightLegMesh.position.set(0, 0, -0.04);
  piCoreGroup.add(rightLegMesh);

  // Royal-violet luminous diamond accent nested in emblem crown
  const crownGeo = new THREE.OctahedronGeometry(0.085, 0);
  geometries.push(crownGeo);
  const crownMesh = new THREE.Mesh(crownGeo, violetEnergyMat);
  crownMesh.position.set(0, 0.62, 0.12);
  piCoreGroup.add(crownMesh);

  group.add(piCoreGroup);

  return {
    group,
    outerRing,
    innerGyroRing,
    violetOrbitRing,
    piCoreGroup,
    disposables: { geometries, materials },
  };
}

export function PionyxCinemaCanvas({
  timeSecRef,
  isPlayingRef,
  onEngineReady,
}: PionyxCinemaCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onEngineReadyRef = useRef(onEngineReady);
  onEngineReadyRef.current = onEngineReady;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL cleanly from GPU renderer string (never user-agent)
    let isSoftwareGl = false;
    let hasWebGl = false;
    try {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (gl) {
        hasWebGl = true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      hasWebGl = false;
    }

    if (!hasWebGl) {
      // Graceful 2D Canvas Fallback if WebGL is disabled
      const fallbackCanvas = document.createElement('canvas');
      fallbackCanvas.style.width = '100%';
      fallbackCanvas.style.height = '100%';
      fallbackCanvas.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(fallbackCanvas);
      const ctx = fallbackCanvas.getContext('2d');
      onEngineReadyRef.current?.('canvas-2d-fallback');

      let rafId = 0;
      const draw2D = () => {
        const w = container.clientWidth || window.innerWidth;
        const h = container.clientHeight || window.innerHeight;
        if (fallbackCanvas.width !== w || fallbackCanvas.height !== h) {
          fallbackCanvas.width = w;
          fallbackCanvas.height = h;
        }
        if (ctx) {
          const t = timeSecRef.current;
          ctx.fillStyle = '#040209';
          ctx.fillRect(0, 0, w, h);
          const cx = w / 2;
          const cy = h * 0.45;
          const rad = Math.min(w, h) * (0.28 + 0.08 * Math.sin(t * 0.7));
          const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rad);
          grad.addColorStop(0, 'rgba(255, 236, 175, 0.85)');
          grad.addColorStop(0.35, 'rgba(232, 177, 67, 0.35)');
          grad.addColorStop(0.7, 'rgba(124, 58, 237, 0.2)');
          grad.addColorStop(1, 'rgba(4, 2, 9, 0)');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        }
        rafId = requestAnimationFrame(draw2D);
      };
      rafId = requestAnimationFrame(draw2D);
      return () => {
        cancelAnimationFrame(rafId);
        container.innerHTML = '';
      };
    }

    // Initialize Real-Time Three.js WebGL Cinema Pipeline
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#030108');
    scene.fog = new THREE.FogExp2('#05020F', 0.028);

    const camera = new THREE.PerspectiveCamera(44, width / Math.max(1, height), 0.1, 160);
    camera.position.set(0, 0.2, 9.5);

    // Mandatory Studio IBL via RoomEnvironment for realistic metallic Pi-gold reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Balanced 3-Point Warm/Cool Cinematic Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#8B5CF6', '#160B2E', 0.65);
    scene.add(hemiLight);

    const goldKeyLight = new THREE.DirectionalLight('#FFE5A3', 2.8);
    goldKeyLight.position.set(5, 4, 6);
    scene.add(goldKeyLight);

    const purpleRimLight = new THREE.DirectionalLight('#9333EA', 2.2);
    purpleRimLight.position.set(-6, -2, -5);
    scene.add(purpleRimLight);

    const sweepSpotLight = new THREE.PointLight('#F6CA65', 6.5, 22, 1.6);
    sweepSpotLight.position.set(-4, 2, 4);
    scene.add(sweepSpotLight);

    const disposablesGeo: THREE.BufferGeometry[] = [];
    const disposablesMat: THREE.Material[] = [];
    const disposablesTex: THREE.Texture[] = [envRT.texture];

    // =========================================================================
    // 1. DEEP 3D COSMIC STARFIELD + FLOATING GOLDEN PARTICLES
    // =========================================================================
    const particleCount = 950;
    const pPositions = new Float32Array(particleCount * 3);
    const pBasePos = new Float32Array(particleCount * 3);
    const pSizes = new Float32Array(particleCount);
    const pColors = new Float32Array(particleCount * 3);
    const cGold = new THREE.Color('#F6CA65');
    const cWhite = new THREE.Color('#FFF6D6');
    const cViolet = new THREE.Color('#A78BFA');

    for (let i = 0; i < particleCount; i += 1) {
      const r = 3.2 + Math.random() * 28;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const x = r * Math.sin(phi) * Math.cos(theta);
      const y = r * Math.sin(phi) * Math.sin(theta) * 0.72;
      const z = r * Math.cos(phi) - 3;

      pPositions[i * 3] = x;
      pPositions[i * 3 + 1] = y;
      pPositions[i * 3 + 2] = z;
      pBasePos[i * 3] = x;
      pBasePos[i * 3 + 1] = y;
      pBasePos[i * 3 + 2] = z;

      pSizes[i] = i % 6 === 0 ? 18 + Math.random() * 22 : 6 + Math.random() * 12;

      const pick = i % 10;
      const col = pick < 6 ? cGold : pick < 8 ? cViolet : cWhite;
      pColors[i * 3] = col.r;
      pColors[i * 3 + 1] = col.g;
      pColors[i * 3 + 2] = col.b;
    }

    const particlesGeo = new THREE.BufferGeometry();
    particlesGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    particlesGeo.setAttribute('aSize', new THREE.BufferAttribute(pSizes, 1));
    particlesGeo.setAttribute('aColor', new THREE.BufferAttribute(pColors, 3));
    disposablesGeo.push(particlesGeo);

    const particlesMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uPixelRatio: { value: renderer.getPixelRatio() },
      },
      vertexShader: `
        attribute float aSize;
        attribute vec3 aColor;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uTime;
        uniform float uPixelRatio;
        void main() {
          vColor = aColor;
          vec3 pos = position;
          pos.y += sin(uTime * 0.65 + position.x * 0.5) * 0.16;
          pos.x += cos(uTime * 0.45 + position.z * 0.4) * 0.12;
          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp((aSize * uPixelRatio) / max(1.5, -mvPosition.z), 1.5, 22.0);
          vAlpha = 0.55 + 0.45 * sin(uTime * 1.9 + position.x * 2.1 + position.y);
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uOpacity;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.2);
          gl_FragColor = vec4(vColor * 1.25, glow * vAlpha * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposablesMat.push(particlesMat);

    const starParticles = new THREE.Points(particlesGeo, particlesMat);
    starParticles.frustumCulled = false;
    scene.add(starParticles);

    // =========================================================================
    // 2. VOLUMETRIC GOLDEN LIGHT BEAMS & ANAMORPHIC LENS FLARE
    // =========================================================================
    const ignitionGroup = new THREE.Group();
    scene.add(ignitionGroup);

    const flareTex = createLensFlareTexture();
    disposablesTex.push(flareTex);

    const flareMat = new THREE.SpriteMaterial({
      map: flareTex,
      color: new THREE.Color('#FFE8A8'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposablesMat.push(flareMat);
    const flareSprite = new THREE.Sprite(flareMat);
    flareSprite.scale.set(10, 4.5, 1);
    ignitionGroup.add(flareSprite);

    // Gleaming 3D Pi-Gold Singularity Seed (guarantees crisp focal star & clean Frame-1 opaque pass)
    const starSeedGeo = new THREE.SphereGeometry(0.12, 24, 18);
    disposablesGeo.push(starSeedGeo);
    const starSeedMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFF5D1'),
      metalness: 0.9,
      roughness: 0.15,
      emissive: new THREE.Color('#F6CA65'),
      emissiveIntensity: 2.2,
    });
    disposablesMat.push(starSeedMat);
    const starSeedMesh = new THREE.Mesh(starSeedGeo, starSeedMat);
    ignitionGroup.add(starSeedMesh);

    // Soft Radial-Falloff Golden Plasma Corona (zero hard white edge)
    const coreGlowGeo = new THREE.SphereGeometry(1.15, 32, 24);
    disposablesGeo.push(coreGlowGeo);
    const coreGlowMat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: 0 },
        uCoreColor: { value: new THREE.Color('#FFF7D6') },
        uGoldColor: { value: new THREE.Color('#F6CA65') },
        uPurpleColor: { value: new THREE.Color('#7C3AED') },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        uniform float uOpacity;
        uniform vec3 uCoreColor;
        uniform vec3 uGoldColor;
        uniform vec3 uPurpleColor;
        void main() {
          float facing = max(0.0, dot(normalize(vNormal), normalize(vViewPos)));
          float hotCore = pow(facing, 5.5);
          float midHalo = pow(facing, 2.4);
          vec3 col = mix(uPurpleColor, uGoldColor, smoothstep(0.08, 0.58, midHalo));
          col = mix(col, uCoreColor, hotCore);
          float alpha = (midHalo * 0.72 + hotCore * 0.55) * uOpacity;
          gl_FragColor = vec4(col * 1.25, alpha);
        }
      `,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposablesMat.push(coreGlowMat);
    const coreGlowMesh = new THREE.Mesh(coreGlowGeo, coreGlowMat);
    ignitionGroup.add(coreGlowMesh);

    // Volumetric God-Ray Cones radiating from golden singularity
    const rayConeGeo = new THREE.ConeGeometry(3.2, 13, 32, 1, true);
    disposablesGeo.push(rayConeGeo);

    const rayShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0 },
        uColorGold: { value: new THREE.Color('#F6CA65') },
        uColorPurple: { value: new THREE.Color('#7C3AED') },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewPos;
        uniform float uTime;
        uniform float uIntensity;
        uniform vec3 uColorGold;
        uniform vec3 uColorPurple;
        void main() {
          float edge = pow(abs(dot(normalize(vNormal), normalize(vViewPos))), 1.25);
          float rays = 0.65 + 0.35 * sin(vUv.x * 20.0 + uTime * 1.1);
          float fade = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
          vec3 col = mix(uColorPurple, uColorGold, smoothstep(0.15, 0.78, vUv.y));
          gl_FragColor = vec4(col * 1.2, edge * rays * fade * uIntensity * 0.36);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposablesMat.push(rayShaderMat);

    const rayCone1 = new THREE.Mesh(rayConeGeo, rayShaderMat);
    rayCone1.rotation.z = Math.PI * 0.32;
    rayCone1.position.set(0, 0, -2.2);
    ignitionGroup.add(rayCone1);

    const rayCone2 = new THREE.Mesh(rayConeGeo, rayShaderMat);
    rayCone2.rotation.z = -Math.PI * 0.36;
    rayCone2.rotation.x = 0.3;
    rayCone2.position.set(0, 0, -2.2);
    ignitionGroup.add(rayCone2);

    // Sleek Expanding Golden Shockwave Ring
    const shockGeo = new THREE.RingGeometry(0.965, 1.0, 72);
    disposablesGeo.push(shockGeo);
    const shockMat = new THREE.MeshBasicMaterial({
      color: '#F6CA65',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposablesMat.push(shockMat);
    const shockRing = new THREE.Mesh(shockGeo, shockMat);
    ignitionGroup.add(shockRing);

    // =========================================================================
    // 3. CINEMATIC 3D EARTH + GLOWING GLOBAL DIGITAL NETWORK ARCS
    // =========================================================================
    const earthGroup = new THREE.Group();
    earthGroup.visible = false;
    scene.add(earthGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const { albedoTex, emissiveTex, roughnessTex } = createProceduralEarthTextures(maxAniso);
    disposablesTex.push(albedoTex, emissiveTex, roughnessTex);

    const EARTH_RADIUS = 2.05;
    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 64, 48);
    disposablesGeo.push(earthGeo);
    const earthMat = new THREE.MeshStandardMaterial({
      map: albedoTex,
      emissiveMap: emissiveTex,
      emissive: new THREE.Color('#FFD27D'),
      emissiveIntensity: 1.55,
      roughnessMap: roughnessTex,
      roughness: 0.72,
      metalness: 0.25,
    });
    disposablesMat.push(earthMat);
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthGroup.add(earthMesh);

    // Fresnel Atmospheric Royal-Purple & Pi-Gold Rim Glow Shader
    const atmoGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.08, 48, 36);
    disposablesGeo.push(atmoGeo);
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: {
        uColorInner: { value: new THREE.Color('#7C3AED') },
        uColorRim: { value: new THREE.Color('#F6CA65') },
        uOpacity: { value: 0.9 },
      },
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mv.xyz;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        uniform vec3 uColorInner;
        uniform vec3 uColorRim;
        uniform float uOpacity;
        void main() {
          float rim = 1.0 - max(0.0, dot(normalize(vViewPos), normalize(vNormal)));
          float glow = pow(rim, 3.0);
          vec3 col = mix(uColorInner, uColorRim, pow(rim, 1.6));
          gl_FragColor = vec4(col * 1.4, glow * uOpacity);
        }
      `,
      transparent: true,
      side: THREE.FrontSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposablesMat.push(atmoMat);
    const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
    earthGroup.add(atmoMesh);

    // 18 Glowing City Hub Beacons (InstancedMesh)
    const hubGeo = new THREE.SphereGeometry(0.036, 12, 12);
    disposablesGeo.push(hubGeo);
    const hubMat = new THREE.MeshBasicMaterial({
      color: '#FFF2C2',
    });
    disposablesMat.push(hubMat);
    const hubInstances = new THREE.InstancedMesh(hubGeo, hubMat, GLOBAL_HUBS.length);
    const hubPositions = GLOBAL_HUBS.map((h) => latLonToVec3(h.lat, h.lon, EARTH_RADIUS * 1.012));
    hubPositions.forEach((pos, idx) => {
      _dummyObj.position.copy(pos);
      _dummyObj.rotation.set(0, 0, 0);
      _dummyObj.scale.setScalar(idx < 5 ? 1.35 : 1.0);
      _dummyObj.updateMatrix();
      hubInstances.setMatrixAt(idx, _dummyObj.matrix);
    });
    hubInstances.instanceMatrix.needsUpdate = true;
    hubInstances.computeBoundingSphere();
    earthGroup.add(hubInstances);

    // 24 Animated Glowing Global Digital Network Arcs (custom GLSL pulse shader)
    const arcShaderMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uReveal: { value: 0 },
        uGold: { value: new THREE.Color('#F6CA65') },
        uViolet: { value: new THREE.Color('#A855F7') },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform float uReveal;
        uniform vec3 uGold;
        uniform vec3 uViolet;
        void main() {
          if (vUv.x > uReveal) discard;
          float pulse = exp(-pow(fract(vUv.x - uTime * 0.42) - 0.5, 2.0) * 48.0);
          float baseLine = 0.28 + 0.72 * pulse;
          vec3 col = mix(uViolet, uGold, clamp(pulse * 1.35 + 0.25, 0.0, 1.0));
          float ends = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
          gl_FragColor = vec4(col * 1.35, baseLine * ends * 0.92);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    disposablesMat.push(arcShaderMat);

    TRADE_ROUTES.forEach(([fromIdx, toIdx]) => {
      const start = hubPositions[fromIdx];
      const end = hubPositions[toIdx];
      if (!start || !end) return;
      const mid = start.clone().add(end).multiplyScalar(0.5);
      const dist = start.distanceTo(end);
      mid.normalize().multiplyScalar(EARTH_RADIUS + 0.28 + dist * 0.26);

      const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
      const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.011, 6, false);
      disposablesGeo.push(tubeGeo);
      const arcMesh = new THREE.Mesh(tubeGeo, arcShaderMat);
      earthGroup.add(arcMesh);
    });

    // Subtle Futuristic Orbital Telemetry Ring around Earth
    const earthOrbitGeo = new THREE.TorusGeometry(EARTH_RADIUS * 1.36, 0.008, 12, 120);
    disposablesGeo.push(earthOrbitGeo);
    const earthOrbitMat = new THREE.MeshBasicMaterial({
      color: '#E8B143',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposablesMat.push(earthOrbitMat);
    const earthOrbitRing = new THREE.Mesh(earthOrbitGeo, earthOrbitMat);
    earthOrbitRing.rotation.x = Math.PI * 0.44;
    earthOrbitRing.rotation.y = 0.22;
    earthGroup.add(earthOrbitRing);

    // =========================================================================
    // 4. COMPOSITE 3D METALLIC PIONYX LOGO MONUMENT
    // =========================================================================
    const monument = buildPionyx3DMonument();
    monument.group.visible = false;
    scene.add(monument.group);
    disposablesGeo.push(...monument.disposables.geometries);
    disposablesMat.push(...monument.disposables.materials);

    // Pre-warm shaders once on GPU devices
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    onEngineReadyRef.current?.('webgl-3d');

    // Responsive resize observer
    const handleResize = () => {
      if (!container) return;
      const nextW = container.clientWidth || window.innerWidth;
      const nextH = container.clientHeight || window.innerHeight;
      camera.aspect = nextW / Math.max(1, nextH);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.setSize(nextW, nextH);
      particlesMat.uniforms.uPixelRatio.value = renderer.getPixelRatio();
    };
    window.addEventListener('resize', handleResize);

    // Animation & 30-second Cinematic Choreography Loop
    let frameId = 0;
    let disposed = false;
    let lastNow = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(() => {
          if (!disposed) frameId = requestAnimationFrame(cb);
        }, 64);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const started = performance.now();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED && performance.now() - started < 180) {
          frameId = window.setTimeout(poll, 12);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(() => {
            if (!disposed) frameId = requestAnimationFrame(cb);
          }, 48);
        }
      };
      frameId = window.setTimeout(poll, 12);
    }

    function updateSceneForTime(t: number, dt: number) {
      const isPortrait = camera.aspect < 0.85;
      const portraitZOffset = isPortrait ? 3.9 : 0;

      // Update global particle & volumetric shader clocks
      particlesMat.uniforms.uTime.value = t;
      rayShaderMat.uniforms.uTime.value = t;
      arcShaderMat.uniforms.uTime.value = t;

      // Subtle continuous golden dust drift & Act III convergence
      starParticles.rotation.y = t * 0.032;
      starParticles.rotation.x = Math.sin(t * 0.14) * 0.05;

      // ---------------------------------------------------------------------
      // ACT I (0s -> 5.0s): Darkness -> Powerful Volumetric Golden Ignition
      // ---------------------------------------------------------------------
      const igniteIn = smoothstep(0.35, 1.85, t);
      const igniteOut = 1.0 - smoothstep(4.5, 6.0, t);
      const ignitePower = igniteIn * igniteOut;
      const logoFlash =
        smoothstep(14.6, 15.8, t) * (1.0 - smoothstep(16.0, 18.6, t));
      const finaleGlow = smoothstep(23.2, 25.0, t) * 0.5;

      const flareStrength = Math.max(ignitePower * 1.25, logoFlash * 1.15, finaleGlow);
      flareMat.opacity = clamp01(flareStrength * 0.98);
      const flareScaleX = (isPortrait ? 8.5 : 12.0) + Math.sin(t * 1.8) * 1.2 + logoFlash * 4.5;
      const flareScaleY = (isPortrait ? 4.8 : 5.8) + ignitePower * 2.4 + logoFlash * 2.4;
      flareSprite.scale.set(flareScaleX, flareScaleY, 1);

      coreGlowMesh.visible = ignitePower > 0.01;
      coreGlowMat.uniforms.uOpacity.value = clamp01(ignitePower * 0.96);
      const coreScale = 0.45 + ignitePower * 1.35 + Math.sin(t * 2.8) * 0.08;
      coreGlowMesh.scale.setScalar(coreScale);

      starSeedMesh.visible = t < 5.6;
      const seedScale = 0.25 + ignitePower * 1.15;
      starSeedMesh.scale.setScalar(seedScale);
      starSeedMat.emissiveIntensity = 0.8 + ignitePower * 2.4;

      rayShaderMat.uniforms.uIntensity.value = Math.max(
        ignitePower * 1.25,
        smoothstep(14.8, 17.5, t) * 0.68
      );
      rayCone1.rotation.y = t * 0.14;
      rayCone2.rotation.y = -t * 0.11;

      // Shockwave ring expands on ignition (0.5s..4.5s) and again on logo impact (15.6s..18.8s)
      if (t >= 0.45 && t <= 4.6) {
        const p = clamp01((t - 0.45) / 3.8);
        shockRing.visible = true;
        const s = 0.35 + p * (isPortrait ? 4.4 : 6.8);
        shockRing.scale.set(s, s, 1);
        shockMat.opacity = (1 - p) * (1 - p) * 0.62;
      } else if (t >= 15.6 && t <= 18.8) {
        const p = clamp01((t - 15.6) / 2.8);
        shockRing.visible = true;
        const s = 0.8 + p * (isPortrait ? 4.2 : 5.8);
        shockRing.scale.set(s, s, 1);
        shockMat.opacity = (1 - p) * (1 - p) * 0.55;
      } else {
        shockRing.visible = false;
      }

      // ---------------------------------------------------------------------
      // ACT II (4.4s -> 15.6s): Cinematic Earth & Global Digital Trade Network
      // ---------------------------------------------------------------------
      const earthEnter = smoothstep(4.2, 6.2, t);
      const earthExit = 1.0 - smoothstep(13.8, 15.4, t);
      const earthVis = earthEnter * earthExit;

      earthGroup.visible = earthVis > 0.01;
      if (earthGroup.visible) {
        const scale = (isPortrait ? 0.72 : 1.0) * (0.45 + 0.55 * earthEnter + (1 - earthExit) * 0.25);
        earthGroup.scale.setScalar(scale);
        earthGroup.position.set(0, isPortrait ? 0.42 : 0.12, (1 - earthEnter) * -4.5);
        // Smooth majestic rotation showing Asia/India -> Europe/Africa -> Americas
        earthGroup.rotation.y = -2.1 + (t - 4.5) * 0.22;
        earthGroup.rotation.z = 0.18;
        earthOrbitRing.rotation.z = t * 0.18;

        // Progressive golden trade arc reveal across 5.6s -> 10.8s
        arcShaderMat.uniforms.uReveal.value = smoothstep(5.6, 10.8, t);
        atmoMat.uniforms.uOpacity.value = 0.95 * earthVis;
        earthMat.emissiveIntensity = 1.25 + 0.65 * smoothstep(6.5, 11.5, t);
      }

      // ---------------------------------------------------------------------
      // ACT III & IV (14.4s -> 30.0s): 3D Metallic PIONYX Emblem Reveal & Finale
      // ---------------------------------------------------------------------
      const logoEnter = smoothstep(14.5, 17.2, t);
      const finaleShift = smoothstep(23.2, 25.4, t);

      monument.group.visible = logoEnter > 0.01;
      if (monument.group.visible) {
        const baseScale = isPortrait ? 0.74 : 0.95;
        const finalScale = isPortrait ? 0.64 : 0.72;
        const targetScale =
          THREE.MathUtils.lerp(baseScale, finalScale, finaleShift) * (0.35 + 0.65 * logoEnter);
        monument.group.scale.setScalar(targetScale);

        // Keep monument cleanly framed above Act III title and Act IV finale copy on mobile portrait
        const targetY = THREE.MathUtils.lerp(
          isPortrait ? 0.95 : 0.55,
          isPortrait ? 1.65 : 1.25,
          finaleShift
        );
        monument.group.position.set(
          0,
          targetY + Math.sin(t * 1.25) * 0.05,
          (1 - logoEnter) * -3.5
        );

        // Heroic dramatic turn-in from side profile to gleaming frontal lockup
        const revealSpin = (1 - logoEnter) * Math.PI * 0.85;
        monument.group.rotation.y = revealSpin + Math.sin((t - 17) * 0.55) * 0.18;
        monument.group.rotation.x = Math.sin(t * 0.45) * 0.06;

        monument.innerGyroRing.rotation.z = t * 0.55;
        monument.innerGyroRing.rotation.x = 0.42 + Math.sin(t * 0.7) * 0.14;
        monument.violetOrbitRing.rotation.z = -t * 0.38;
        monument.violetOrbitRing.rotation.y = -0.3 + Math.cos(t * 0.5) * 0.18;
      }

      // Sweeping metallic specular highlight light orbiting in front of hero objects
      sweepSpotLight.position.set(
        Math.cos(t * 1.1) * 4.5,
        1.6 + Math.sin(t * 0.85) * 1.4,
        4.2
      );
      goldKeyLight.intensity = 2.4 + flareStrength * 1.4;

      // ---------------------------------------------------------------------
      // CINEMATIC CAMERA CHOREOGRAPHY (Smooth Damping across all 4 Acts)
      // ---------------------------------------------------------------------
      if (t < 5.0) {
        // Slow dramatic push-in out of deep darkness toward the golden spark
        const p = smoothstep(0, 5.0, t);
        _camPos.set(Math.sin(t * 0.4) * 0.45, 0.15, 8.6 - p * 2.0 + portraitZOffset * 0.35);
        _camTarget.set(0, 0, 0);
      } else if (t < 14.6) {
        // Sweeping orbital crane arc around glowing Earth
        const p = smoothstep(5.0, 14.6, t);
        const angle = -0.35 + p * 0.85;
        const radius = 6.9 - Math.sin(p * Math.PI) * 0.85 + portraitZOffset;
        _camPos.set(
          Math.sin(angle) * radius,
          0.65 - p * 0.35,
          Math.cos(angle) * radius
        );
        _camTarget.set(0, isPortrait ? 0.3 : 0.08, 0);
      } else if (t < 23.4) {
        // Dramatic dolly-in hero showcase of the 3D Metallic PIONYX Emblem
        const p = smoothstep(14.6, 23.4, t);
        _camPos.set(
          Math.sin(p * Math.PI) * 0.85,
          0.35 - p * 0.15,
          6.8 - p * 1.1 + portraitZOffset * 0.68
        );
        _camTarget.set(0, isPortrait ? 0.35 : 0.2, 0);
      } else {
        // Serene wide cinema framing for Grand Finale Lockup
        _camPos.set(Math.sin(t * 0.35) * 0.35, 0.25, 6.2 + portraitZOffset * 0.72);
        _camTarget.set(0, isPortrait ? 0.35 : 0.2, 0);
      }

      const dampFactor = Math.min(1, 1 - Math.exp(-3.2 * Math.max(0.016, dt)));
      camera.position.lerp(_camPos, dampFactor);
      camera.lookAt(_camTarget);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;

      // Render smooth idle breathing even if paused on finale
      const t = timeSecRef.current;
      updateSceneForTime(t, isPlayingRef.current ? dt : 0.016);
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);

      disposablesGeo.forEach((g) => g.dispose());
      disposablesMat.forEach((m) => m.dispose());
      disposablesTex.forEach((tx) => tx.dispose());
      renderer.dispose();
      container.innerHTML = '';
    };
  }, [timeSecRef, isPlayingRef]);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full overflow-hidden bg-[#030108]"
    />
  );
}

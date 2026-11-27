import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createTextureLibrary } from './sim/textures';
import {
  applyHumanPose,
  createRiggedHuman,
  HumanPoseParams,
  HumanRig,
} from './sim/humanCharacter';
import { buildPedestrianSystem } from './sim/pedestrianSystem';
import { buildZombieSystem } from './sim/zombieSystem';
import { buildCrimeDirector } from './sim/crimeDirector';
import { SharedWeaponFxPool } from './sim/sharedWeapon';
import { CollisionWorld, ROADS, SIGNALIZED_INTERSECTIONS } from './sim/mapData';
import { MetroStationRuntimeInfo } from './sim/metroSystem';
import { Sun, Moon, Users, Skull, ShieldAlert, Eye, Home, MapPin } from 'lucide-react';

type CameraPresetId =
  | 'street_corner'
  | 'room'
  | 'face_closeup'
  | 'crowd'
  | 'horde'
  | 'crew';

interface ShowcaseActor {
  rig: HumanRig;
  mode: HumanPoseParams['mode'];
  phase: number;
  variantStyle: number;
  windStrength: number;
  strapTargetLocal?: { x: number; y: number; z: number };
  baseX: number;
  baseY: number;
  baseZ: number;
  yaw: number;
  walkRadius?: number;
}

interface LabStats {
  fps: number;
  frameMs: number;
  pedCount: number;
  zombieAlive: number;
  zombieReady: boolean;
  crimeActors: number;
  crewState: string;
  crewSuspicion: number;
  subtitle: string;
}

function buildLabCollisionWorld(): CollisionWorld {
  const cw = new CollisionWorld();
  // Corner room & storefront building footprint (NW block: x in [-24, -10], z in [-24, -10])
  // Leave the south/east interior room open for cameras while giving solid outer corner walls for LOS tests
  cw.addBox(-24, -24, -23.4, -10);
  cw.addBox(-24, -24, -10, -23.4);
  // NE block commercial building
  cw.addBox(12, -32, 34, -12);
  // SE block apartment building
  cw.addBox(12, 12, 34, 34);
  // SW block cover wall near gang crew
  cw.addBox(-22, 16, -15, 22);
  cw.addBox(-34, 18, -31, 28);
  return cw;
}

function buildMetroStations(): MetroStationRuntimeInfo[] {
  const coords: Array<[number, number, number]> = [
    [28, -28, 0],
    [-42, -42, Math.PI * 0.5],
    [42, 42, -Math.PI * 0.5],
    [-82, 24, 0],
    [82, -24, Math.PI],
    [24, 82, Math.PI * 0.5],
    [-24, -82, -Math.PI * 0.5],
    [96, 96, 0],
  ];
  return coords.map(([x, z, yaw], i) => ({
    id: `station_${i}`,
    yaw,
    platWorldX: x,
    platWorldY: 0.14,
    platWorldZ: z,
    streetX: x + 6,
    streetZ: z + 6,
  }));
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPresetId>('street_corner');
  const [isNight, setIsNight] = useState(false);
  const [playerWalking, setPlayerWalking] = useState(false);
  const [stats, setStats] = useState<LabStats>({
    fps: 60,
    frameMs: 16.6,
    pedCount: 314,
    zombieAlive: 0,
    zombieReady: false,
    crimeActors: 0,
    crewState: 'patrol',
    crewSuspicion: 0,
    subtitle: '',
  });

  const presetFnRef = useRef<((id: CameraPresetId) => void) | null>(null);
  const nightStateRef = useRef(isNight);
  nightStateRef.current = isNight;
  const playerWalkRef = useRef(playerWalking);
  playerWalkRef.current = playerWalking;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#9cb4c9');
    scene.fog = new THREE.FogExp2('#9cb4c9', 0.0042);

    const camera = new THREE.PerspectiveCamera(
      48,
      container.clientWidth / container.clientHeight,
      0.1,
      1800
    );
    camera.position.set(11.5, 4.4, 14.5);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.minDistance = 0.55;
    controls.maxDistance = 160;
    controls.target.set(-2.5, 1.3, -2.5);
    controls.update();

    // --- Textures & Environment ---
    const textures = createTextureLibrary(renderer);
    const collisionWorld = buildLabCollisionWorld();
    const metroStations = buildMetroStations();

    // Lighting rig (day / night cross-fade)
    const hemiLight = new THREE.HemisphereLight('#d8e8ff', '#3a424d', 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff5e4', 2.2);
    sunLight.position.set(42, 68, 36);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 200;
    const d = 55;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const roomWarmLight = new THREE.PointLight('#ffcf96', 2.6, 18, 1.5);
    roomWarmLight.position.set(-16.5, 3.1, -16.5);
    scene.add(roomWarmLight);

    const streetLampLights: THREE.PointLight[] = [];
    const lampCoords: Array<[number, number]> = [
      [-8.2, -8.2],
      [8.2, -8.2],
      [-8.2, 8.2],
      [8.2, 8.2],
      [-24, 24],
    ];

    // Base ground & wet asphalt roads
    const groundGeo = new THREE.PlaneGeometry(3400, 3400);
    groundGeo.rotateX(-Math.PI * 0.5);
    textures.grassGroundMap.repeat.set(220, 220);
    textures.grassGroundBump.repeat.set(220, 220);
    const groundMat = new THREE.MeshStandardMaterial({
      map: textures.grassGroundMap,
      bumpMap: textures.grassGroundBump,
      bumpScale: 0.04,
      roughness: 0.9,
      metalness: 0.02,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const plazaMat = new THREE.MeshStandardMaterial({
      map: textures.sidewalkMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.02,
      roughness: 0.85,
      color: '#aeb5be',
    });
    const plazaMesh = new THREE.Mesh(new THREE.BoxGeometry(280, 0.14, 280), plazaMat);
    plazaMesh.position.set(0, 0.01, 0);
    plazaMesh.receiveShadow = true;
    scene.add(plazaMesh);

    const roadMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltMap,
      roughnessMap: textures.asphaltRoughness,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.02,
      roughness: 0.38,
      metalness: 0.08,
    });
    const streetMat = new THREE.MeshStandardMaterial({
      map: textures.asphaltDottedMap,
      roughnessMap: textures.asphaltRoughness,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.02,
      roughness: 0.42,
      metalness: 0.06,
    });

    for (const r of ROADS) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const a = r.points[i];
        const b = r.points[i + 1];
        const len = Math.hypot(b.x - a.x, b.z - a.z);
        const geo = new THREE.PlaneGeometry(r.width, len);
        geo.rotateX(-Math.PI * 0.5);
        const mesh = new THREE.Mesh(geo, r.kind === 'avenue' ? roadMat : streetMat);
        mesh.position.set((a.x + b.x) * 0.5, 0.085, (a.z + b.z) * 0.5);
        mesh.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
        mesh.receiveShadow = true;
        scene.add(mesh);
      }
    }

    // Crosswalk zebra stripes at the central Street Corner (0, 0)
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.65 });
    const stripeGeo = new THREE.PlaneGeometry(0.45, 2.4);
    stripeGeo.rotateX(-Math.PI * 0.5);
    for (let s = -4; s <= 4; s++) {
      for (const side of [-1, 1]) {
        const m1 = new THREE.Mesh(stripeGeo, stripeMat);
        m1.position.set(s * 1.1, 0.092, side * 7.6);
        scene.add(m1);

        const m2 = new THREE.Mesh(stripeGeo, stripeMat);
        m2.rotation.y = Math.PI * 0.5;
        m2.position.set(side * 7.6, 0.092, s * 1.1);
        scene.add(m2);
      }
    }

    // Streetlamps around the corner & alley
    const poleMat = new THREE.MeshStandardMaterial({ color: '#242b33', roughness: 0.45, metalness: 0.7 });
    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#ffe8b6',
      emissive: '#ffb84d',
      emissiveIntensity: 0.4,
    });
    for (const [lx, lz] of lampCoords) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 5.2, 8), poleMat);
      pole.position.set(lx, 2.68, lz);
      pole.castShadow = true;
      scene.add(pole);

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), poleMat);
      arm.position.set(lx + (lx < 0 ? 0.4 : -0.4), 5.25, lz);
      scene.add(arm);

      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), bulbMat);
      globe.position.set(lx + (lx < 0 ? 0.8 : -0.8), 5.15, lz);
      scene.add(globe);

      const light = new THREE.PointLight('#ffca7a', 0, 26, 1.6);
      light.position.set(lx + (lx < 0 ? 0.8 : -0.8), 4.9, lz);
      scene.add(light);
      streetLampLights.push(light);
    }

    // Surrounding urban blocks with procedural Russian facade textures
    const addBuilding = (
      x: number,
      z: number,
      w: number,
      h: number,
      dLen: number,
      style: keyof typeof textures.buildingMaterials
    ) => {
      const matSet = textures.buildingMaterials[style];
      const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, dLen), [
        matSet.side,
        matSet.side,
        matSet.roof,
        matSet.roof,
        matSet.side,
        matSet.side,
      ]);
      box.position.set(x, h * 0.5 + 0.08, z);
      box.castShadow = true;
      box.receiveShadow = true;
      scene.add(box);
    };

    addBuilding(23, -22, 22, 16, 20, 'commercial_ochre');
    addBuilding(23, 23, 22, 20, 22, 'brick_apt_red');
    addBuilding(-32, 26, 18, 18, 22, 'panelka_teal');
    addBuilding(-46, -24, 18, 15, 22, 'commercial_mint');

    // Low tactical cover walls near SW crew
    const coverMat = new THREE.MeshStandardMaterial({
      map: textures.concreteWeatheredMap,
      bumpMap: textures.concreteBump,
      bumpScale: 0.03,
      roughness: 0.85,
    });
    const cover1 = new THREE.Mesh(new THREE.BoxGeometry(7, 1.35, 1.2), coverMat);
    cover1.position.set(-18.5, 0.75, 19);
    cover1.castShadow = true;
    cover1.receiveShadow = true;
    scene.add(cover1);

    // --- Interior Room at NW Corner (-24..-10, -24..-10) ---
    const roomGroup = new THREE.Group();
    const woodFloorMat = new THREE.MeshStandardMaterial({
      color: '#5a4332',
      roughness: 0.62,
      metalness: 0.05,
    });
    const roomFloor = new THREE.Mesh(new THREE.BoxGeometry(14, 0.1, 14), woodFloorMat);
    roomFloor.position.set(-17, 0.13, -17);
    roomFloor.receiveShadow = true;
    roomGroup.add(roomFloor);

    const wallMat = new THREE.MeshStandardMaterial({
      color: '#cbd2d9',
      roughness: 0.82,
    });
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(14, 3.8, 0.3), wallMat);
    northWall.position.set(-17, 2.0, -23.85);
    northWall.castShadow = true;
    northWall.receiveShadow = true;
    roomGroup.add(northWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.8, 14), wallMat);
    westWall.position.set(-23.85, 2.0, -17);
    westWall.castShadow = true;
    westWall.receiveShadow = true;
    roomGroup.add(westWall);

    // Glass storefront window on East wall facing the street corner
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: '#d9ecff',
      transparent: true,
      opacity: 0.24,
      roughness: 0.08,
      metalness: 0.1,
    });
    const glassWindow = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.8, 10), glassMat);
    glassWindow.position.set(-10.1, 1.6, -17);
    roomGroup.add(glassWindow);

    // Ceiling + overhead metro/room strap rail
    const ceiling = new THREE.Mesh(new THREE.BoxGeometry(14, 0.22, 14), wallMat);
    ceiling.position.set(-17, 3.9, -17);
    roomGroup.add(ceiling);

    const strapRailMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.28 });
    const railBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 6.0, 10), strapRailMat);
    railBar.rotation.x = Math.PI * 0.5;
    railBar.position.set(-13.8, 2.15, -17);
    roomGroup.add(railBar);

    // Room table, chairs & service desk
    const furnitureMat = new THREE.MeshStandardMaterial({ color: '#3b2b22', roughness: 0.65 });
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.85, 1.1), furnitureMat);
    desk.position.set(-20.5, 0.6, -19.8);
    desk.castShadow = true;
    roomGroup.add(desk);

    const chair1 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.46, 0.55), furnitureMat);
    chair1.position.set(-16.2, 0.36, -14.2);
    roomGroup.add(chair1);

    const chair2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.46, 0.55), furnitureMat);
    chair2.position.set(-14.6, 0.36, -14.2);
    roomGroup.add(chair2);

    const cafeTable = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.74, 16), furnitureMat);
    cafeTable.position.set(-15.4, 0.52, -13.1);
    roomGroup.add(cafeTable);

    scene.add(roomGroup);

    // --- Showcase HumanRig Characters (Street Corner + Room, exact createRiggedHuman / applyHumanPose) ---
    const showcase: ShowcaseActor[] = [];
    const spawnShowcase = (
      variantIdx: number,
      mode: HumanPoseParams['mode'],
      x: number,
      y: number,
      z: number,
      yaw: number,
      windStrength: number,
      forcedOutfit?: Parameters<typeof createRiggedHuman>[2],
      forcedActivity?: Parameters<typeof createRiggedHuman>[3],
      strapTargetLocal?: { x: number; y: number; z: number },
      walkRadius?: number
    ) => {
      const rig = createRiggedHuman(variantIdx, textures, forcedOutfit, forcedActivity);
      rig.root.position.set(x, y, z);
      rig.root.rotation.y = yaw;
      scene.add(rig.root);
      showcase.push({
        rig,
        mode,
        phase: variantIdx * 0.91,
        variantStyle: variantIdx,
        windStrength,
        strapTargetLocal,
        baseX: x,
        baseY: y,
        baseZ: z,
        yaw,
        walkRadius,
      });
    };

    // Room occupants: living inside the corner room
    spawnShowcase(2, 'seated', -16.2, 0.14, -14.2, 0.25, 0.08, 'tailored_blazer', 'newspaper');
    spawnShowcase(6, 'seated', -14.6, 0.14, -14.2, -0.35, 0.08, 'cardigan_scarf', 'phone');
    spawnShowcase(12, 'worker_desk', -20.5, 0.14, -20.6, 0, 0.05, 'station_barista', 'none');
    spawnShowcase(4, 'standing_strap', -13.8, 0.14, -17.0, Math.PI * 0.5, 0.10, 'trench_coat', 'none', {
      x: 0.14,
      y: 1.72,
      z: 0.22,
    });
    spawnShowcase(14, 'standing_idle', -12.4, 0.14, -12.2, 0.65, 0.12, 'leather_biker', 'cigarette');

    // Street Corner occupants: close-up + walking + guide
    spawnShowcase(1, 'standing_idle', -8.8, 0.09, -8.8, Math.PI * 0.25, 0.65, 'trench_coat', 'cigarette');
    spawnShowcase(7, 'standing_idle', -7.8, 0.09, -9.8, Math.PI * 0.15, 0.62, 'puffer_jacket', 'phone');
    spawnShowcase(18, 'worker_guide', 8.4, 0.09, -8.4, -Math.PI * 0.75, 0.65, 'transit_security', 'none');
    spawnShowcase(5, 'walking', -9.2, 0.09, 9.2, 0, 0.85, 'hoodie_parka', 'none', undefined, 3.2);

    // --- 314-Agent City Pedestrian + Gang System ---
    const pedSystem = buildPedestrianSystem(textures, metroStations, collisionWorld);
    scene.add(pedSystem.root);

    // --- Undead Zombie System (GLB + Mixamo FBX) ---
    const zombieSystem = buildZombieSystem(collisionWorld, 71059);
    scene.add(zombieSystem.root);

    // --- Ambient Crime Director (Shared Weapon & Intensity Spread) ---
    const crimeFxPool = new SharedWeaponFxPool(24);
    scene.add(crimeFxPool.root);
    const crimeDirector = buildCrimeDirector(collisionWorld, crimeFxPool, 94112);
    scene.add(crimeDirector.root);

    // Player proxy marker (used when walking with WASD to trigger gang '?' suspicion & zombie chase)
    const playerPos = new THREE.Vector3(-12, 0.09, 14);
    const playerMarker = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 1.7, 12),
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.4, metalness: 0.2 })
    );
    playerMarker.position.set(playerPos.x, 0.94, playerPos.z);
    playerMarker.visible = false;
    scene.add(playerMarker);

    const keysDown = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => keysDown.add(e.code);
    const onKeyUp = (e: KeyboardEvent) => keysDown.delete(e.code);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    // Camera preset transitions
    const jumpPreset = (id: CameraPresetId) => {
      setPreset(id);
      if (id === 'street_corner') {
        camera.position.set(11.5, 4.4, 14.5);
        controls.target.set(-2.5, 1.3, -2.5);
      } else if (id === 'room') {
        camera.position.set(-11.2, 2.4, -10.8);
        controls.target.set(-17.2, 1.25, -16.8);
      } else if (id === 'face_closeup') {
        camera.position.set(-8.05, 1.72, -8.05);
        controls.target.set(-8.8, 1.66, -8.8);
      } else if (id === 'crowd') {
        camera.position.set(34, 16, 36);
        controls.target.set(0, 1.0, 0);
      } else if (id === 'horde') {
        const zTarget =
          zombieSystem.agents.find((z) => z.zone === 'ghetto' && z.alive && !z.dormant) ??
          zombieSystem.agents.find((z) => z.alive && !z.dormant);
        if (zTarget) {
          camera.position.set(zTarget.x + 10, zTarget.y + 4.5, zTarget.z + 11);
          controls.target.set(zTarget.x, zTarget.y + 1.1, zTarget.z);
        }
      } else if (id === 'crew') {
        const crew = pedSystem.getGangCrewStates()[0];
        if (crew) {
          camera.position.set(crew.anchorX + 10.5, 4.2, crew.anchorZ + 10.5);
          controls.target.set(crew.anchorX, 1.2, crew.anchorZ);
        }
      }
      controls.update();
    };
    presetFnRef.current = jumpPreset;

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / container.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener('resize', onResize);

    // --- Main Animation Loop ---
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let smoothFrameMs = 16.6;
    let uiTimer = 0;
    const pedTargetsScratch: Array<{ id: string; x: number; y: number; z: number }> = [];
    const metroFlags = metroStations.map(() => false);
    const busFlags = new Array(18).fill(false);

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const rawDt = (now - lastTime) * 0.001;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      elapsed += dt;

      const tStart = performance.now();

      // Day / Night cross-fade
      const night = nightStateRef.current;
      const bgTarget = night ? new THREE.Color('#09101a') : new THREE.Color('#9cb4c9');
      (scene.background as THREE.Color).lerp(bgTarget, dt * 4);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(scene.background as THREE.Color);
        scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, night ? 0.0085 : 0.0038, dt * 4);
      }
      sunLight.intensity = THREE.MathUtils.lerp(sunLight.intensity, night ? 0.25 : 2.2, dt * 4);
      hemiLight.intensity = THREE.MathUtils.lerp(hemiLight.intensity, night ? 0.42 : 1.15, dt * 4);
      roomWarmLight.intensity = THREE.MathUtils.lerp(roomWarmLight.intensity, night ? 4.2 : 2.2, dt * 4);
      bulbMat.emissiveIntensity = night ? 2.4 : 0.25;
      for (const l of streetLampLights) {
        l.intensity = THREE.MathUtils.lerp(l.intensity, night ? 6.5 : 0.0, dt * 4);
      }
      for (const em of textures.emissiveMaterials) {
        em.emissiveIntensity = THREE.MathUtils.lerp(em.emissiveIntensity, night ? 1.35 : 0.15, dt * 4);
      }

      // Optional WASD player proxy movement for testing '?' suspicion & zombie detection
      const walkingMode = playerWalkRef.current;
      playerMarker.visible = walkingMode;
      if (walkingMode) {
        let mx = 0;
        let mz = 0;
        if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) mz -= 1;
        if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) mz += 1;
        if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) mx -= 1;
        if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) mx += 1;
        if (mx !== 0 || mz !== 0) {
          const len = Math.hypot(mx, mz);
          const nx = playerPos.x + (mx / len) * 5.2 * dt;
          const nz = playerPos.z + (mz / len) * 5.2 * dt;
          const res = collisionWorld.resolveCircle(nx, nz, 0.35);
          playerPos.x = res.x;
          playerPos.z = res.z;
          playerMarker.position.set(playerPos.x, 0.94, playerPos.z);
          controls.target.set(playerPos.x, 1.2, playerPos.z);
        }
      }

      // Update showcase HumanRig characters
      for (let i = 0; i < showcase.length; i++) {
        const s = showcase[i];
        if (s.mode === 'walking' && s.walkRadius) {
          const ang = elapsed * 0.48 + s.phase;
          const px = s.baseX + Math.cos(ang) * s.walkRadius;
          const pz = s.baseZ + Math.sin(ang) * s.walkRadius;
          s.rig.root.position.set(px, s.baseY, pz);
          s.rig.root.rotation.y = Math.atan2(-Math.sin(ang), Math.cos(ang));
        }
        applyHumanPose(s.rig, {
          mode: s.mode,
          elapsed,
          phase: s.phase,
          variantStyle: s.variantStyle,
          windStrength: s.windStrength,
          strapTargetLocal: s.strapTargetLocal,
          walkCycle: elapsed * 6.8 + s.phase,
        });
      }

      // Update 314-agent pedestrian + gang system
      const activePlayerPos = walkingMode ? playerPos : camera.position;
      pedSystem.update(dt, elapsed, busFlags, metroFlags, {
        pos: activePlayerPos,
        inVehicle: false,
        speedKmh: 0,
      });

      // Collect living pedestrian coordinates for zombies & crime director
      pedTargetsScratch.length = 0;
      const peds = pedSystem.agents;
      for (let i = 0; i < peds.length; i += 4) {
        const a = peds[i];
        if (a.alive && a.role !== 'metro_plat') {
          pedTargetsScratch.push({ id: a.id, x: a.x, y: a.y, z: a.z });
        }
      }

      // Update undead zombies & crime director
      zombieSystem.update(
        dt,
        elapsed,
        { pos: activePlayerPos, inVehicle: false, speedKmh: 0 },
        pedTargetsScratch,
        (pedId, dmg, fromPos) => {
          pedSystem.applyDamageToAgent(pedId, dmg, fromPos);
        }
      );

      crimeFxPool.update(dt);
      crimeDirector.update(
        dt,
        elapsed,
        [],
        pedTargetsScratch,
        (pedId, dmg, fromPos) => {
          pedSystem.applyDamageToAgent(pedId, dmg, fromPos);
        },
        { pos: activePlayerPos, inVehicle: false, speedKmh: 0 }
      );

      controls.update();
      renderer.render(scene, camera);

      const frameCost = performance.now() - tStart;
      smoothFrameMs = smoothFrameMs * 0.92 + frameCost * 0.08;

      uiTimer += dt;
      if (uiTimer >= 0.25) {
        uiTimer = 0;
        const zSum = zombieSystem.getSummary();
        const cSum = crimeDirector.getSummary();
        const crew0 = pedSystem.getGangCrewStates()[0];
        setStats({
          fps: Math.round(1000 / Math.max(1, rawDt * 1000)),
          frameMs: Number(smoothFrameMs.toFixed(2)),
          pedCount: pedSystem.totalCount,
          zombieAlive: zSum.alive,
          zombieReady: zSum.ready,
          crimeActors: cSum.activeActors,
          crewState: crew0?.state ?? 'patrol',
          crewSuspicion: Math.round((crew0?.maxSuspicion ?? 0) * 100),
          subtitle: pedSystem.getActiveSubtitle(activePlayerPos.x, activePlayerPos.y, activePlayerPos.z),
        });
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      controls.dispose();
      zombieSystem.dispose();
      crimeDirector.dispose();
      textures.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const presets: Array<{ id: CameraPresetId; label: string; icon: typeof MapPin }> = [
    { id: 'street_corner', label: 'Street Corner', icon: MapPin },
    { id: 'room', label: 'Inside Room', icon: Home },
    { id: 'face_closeup', label: 'Face Close-Up', icon: Eye },
    { id: 'crowd', label: '314 Crowd', icon: Users },
    { id: 'horde', label: 'Undead Horde', icon: Skull },
    { id: 'crew', label: 'Hostile Crew', icon: ShieldAlert },
  ];

  return (
    <div className="relative w-full h-full bg-[#0b1016] text-slate-100 select-none overflow-hidden">
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-left compact Lab Header & Stats */}
      <div className="pointer-events-none absolute top-4 left-4 flex flex-col gap-2">
        <div className="pointer-events-auto bg-slate-950/80 backdrop-blur-md border border-slate-800/80 rounded-lg px-4 py-2.5 shadow-xl">
          <div className="flex items-center gap-3">
            <h1 className="text-sm font-semibold tracking-wide uppercase text-slate-100">
              Kronsk Character &amp; Enemy Lab
            </h1>
            <span className="text-xs font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 rounded">
              {stats.fps} FPS · {stats.frameMs} ms
            </span>
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono text-slate-300">
            <span>Civilians: {stats.pedCount}</span>
            <span>
              Undead: {stats.zombieAlive} {stats.zombieReady ? '(Mixamo GLB)' : '(loading...)'}
            </span>
            <span>Crime Actors: {stats.crimeActors}</span>
            <span>
              Crew: {stats.crewState} ({stats.crewSuspicion}%)
            </span>
          </div>
        </div>
      </div>

      {/* Top-right Lighting & Player Proxy Controls */}
      <div className="absolute top-4 right-4 flex items-center gap-2">
        <button
          onClick={() => setPlayerWalking((v) => !v)}
          className={`px-3 py-2 rounded-lg text-xs font-medium border backdrop-blur-md transition cursor-pointer ${
            playerWalking
              ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
              : 'bg-slate-950/80 border-slate-800/80 text-slate-300 hover:bg-slate-900'
          }`}
          title="Toggle WASD player proxy to test '?' suspicion and zombie chase"
        >
          {playerWalking ? 'WASD Proxy: ON' : 'WASD Proxy: OFF'}
        </button>

        <button
          onClick={() => setIsNight((v) => !v)}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-950/80 border border-slate-800/80 text-slate-200 hover:bg-slate-900 backdrop-blur-md transition cursor-pointer"
        >
          {isNight ? <Sun className="w-3.5 h-3.5 text-amber-300" /> : <Moon className="w-3.5 h-3.5 text-sky-300" />}
          {isNight ? 'Day Street' : 'Night Street'}
        </button>
      </div>

      {/* Optional ambient pedestrian subtitle */}
      {stats.subtitle && (
        <div className="pointer-events-none absolute bottom-20 left-1/2 -translate-x-1/2 bg-slate-950/85 border border-slate-700/70 px-4 py-1.5 rounded-md text-xs text-slate-100">
          “{stats.subtitle}”
        </div>
      )}

      {/* Bottom Camera Presets */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-1.5 bg-slate-950/80 backdrop-blur-md border border-slate-800/80 rounded-xl p-1.5 shadow-xl max-w-[95vw]">
        {presets.map((p) => {
          const Icon = p.icon;
          const active = preset === p.id;
          return (
            <button
              key={p.id}
              onClick={() => presetFnRef.current?.(p.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                active
                  ? 'bg-slate-100 text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

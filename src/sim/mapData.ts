export type BuildingStyle =
  | 'commercial_brick'
  | 'commercial_ochre'
  | 'commercial_mint'
  | 'commercial_burgundy'
  | 'commercial_cream'
  | 'commercial_slate'
  | 'brick_apt_red'
  | 'brick_apt_terracotta'
  | 'brick_apt_dark'
  | 'panelka_grey'
  | 'panelka_sand'
  | 'panelka_teal'
  | 'panelka_rose'
  | 'panelka_cobalt'
  | 'military_bunker'
  | 'prison_block'
  | 'industrial_warehouse'
  | 'dock_shed'
  | 'industrial_concrete';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Aabb2D {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export interface CircleResolveResult {
  hit: boolean;
  x: number;
  z: number;
  nx: number;
  nz: number;
}

export class CollisionWorld {
  private boxes: Aabb2D[] = [];

  constructor(initialBoxes: Aabb2D[] = []) {
    this.boxes = [...initialBoxes];
  }

  public addBox(minX: number, minZ: number, maxX: number, maxZ: number): void {
    this.boxes.push({
      minX: Math.min(minX, maxX),
      minZ: Math.min(minZ, maxZ),
      maxX: Math.max(minX, maxX),
      maxZ: Math.max(minZ, maxZ),
    });
  }

  public resolveCircle(x: number, z: number, radius: number): CircleResolveResult {
    let cx = x;
    let cz = z;
    let hit = false;
    let nx = 0;
    let nz = 0;

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const closestX = Math.max(b.minX, Math.min(cx, b.maxX));
      const closestZ = Math.max(b.minZ, Math.min(cz, b.maxZ));
      const dx = cx - closestX;
      const dz = cz - closestZ;
      const d2 = dx * dx + dz * dz;

      if (d2 < radius * radius) {
        hit = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          nx = dx / d;
          nz = dz / d;
          cx = closestX + nx * radius;
          cz = closestZ + nz * radius;
        } else {
          // Center inside box — push out nearest face
          const dl = Math.abs(cx - b.minX);
          const dr = Math.abs(b.maxX - cx);
          const dt = Math.abs(cz - b.minZ);
          const db = Math.abs(b.maxZ - cz);
          const m = Math.min(dl, dr, dt, db);
          if (m === dl) {
            cx = b.minX - radius;
            nx = -1;
            nz = 0;
          } else if (m === dr) {
            cx = b.maxX + radius;
            nx = 1;
            nz = 0;
          } else if (m === dt) {
            cz = b.minZ - radius;
            nx = 0;
            nz = -1;
          } else {
            cz = b.maxZ + radius;
            nx = 0;
            nz = 1;
          }
        }
      }
    }

    return { hit, x: cx, z: cz, nx, nz };
  }

  public hasLineOfSight(x0: number, z0: number, x1: number, z1: number): boolean {
    const dx = x1 - x0;
    const dz = z1 - z0;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      let tmin = 0;
      let tmax = 1;

      if (Math.abs(dx) < 1e-8) {
        if (x0 < b.minX || x0 > b.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (b.minX - x0) * inv;
        let t2 = (b.maxX - x0) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dz) < 1e-8) {
        if (z0 < b.minZ || z0 > b.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (b.minZ - z0) * inv;
        let t2 = (b.maxZ - z0) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (tmin <= tmax && tmax >= 0 && tmin <= 1) {
        return false;
      }
    }
    return true;
  }
}

export function getTerrainHeight(_x: number, _z: number): number {
  return 0.02;
}

export function getRoadElevationAt(_x: number, _z: number): number {
  return 0.08;
}

export function getDistrictAt(x: number, z: number): string {
  if (x >= 1500) return 'D8 Quay';
  if (x >= 1000 && z >= -200 && z <= 260) return 'D7 Ghetto';
  if ((x >= 520 && x <= 920 && z >= -560 && z <= -60) || x <= -640) return 'D5 Forest';
  if (x >= 260 && x <= 580 && z >= -300 && z <= 200) return 'D2 Harbor';
  if (x <= -200 && z <= -60) return 'D3 Old Town';
  if (x <= -240 && z > -100) return 'D4 Industrial';
  return 'D1 Downtown';
}

export interface RoadSegmentDef {
  id: string;
  kind: 'avenue' | 'street' | 'ramp' | 'bridge';
  width: number;
  points: { x: number; z: number }[];
}

// Urban street grid centered on the Street Corner intersection at (0, 0)
export const ROADS: RoadSegmentDef[] = [
  {
    id: 'ave_ew_main',
    kind: 'avenue',
    width: 12,
    points: [
      { x: -160, z: 0 },
      { x: 0, z: 0 },
      { x: 160, z: 0 },
    ],
  },
  {
    id: 'ave_ns_main',
    kind: 'avenue',
    width: 12,
    points: [
      { x: 0, z: -160 },
      { x: 0, z: 0 },
      { x: 0, z: 160 },
    ],
  },
  {
    id: 'st_ew_north',
    kind: 'street',
    width: 9,
    points: [
      { x: -160, z: -64 },
      { x: 0, z: -64 },
      { x: 160, z: -64 },
    ],
  },
  {
    id: 'st_ew_south',
    kind: 'street',
    width: 9,
    points: [
      { x: -160, z: 64 },
      { x: 0, z: 64 },
      { x: 160, z: 64 },
    ],
  },
  {
    id: 'st_ns_west',
    kind: 'street',
    width: 9,
    points: [
      { x: -64, z: -160 },
      { x: -64, z: 0 },
      { x: -64, z: 160 },
    ],
  },
  {
    id: 'st_ns_east',
    kind: 'street',
    width: 9,
    points: [
      { x: 64, z: -160 },
      { x: 64, z: 0 },
      { x: 64, z: 160 },
    ],
  },
  {
    id: 'st_ew_far_north',
    kind: 'street',
    width: 9,
    points: [
      { x: -160, z: -128 },
      { x: 0, z: -128 },
      { x: 160, z: -128 },
    ],
  },
  {
    id: 'st_ew_far_south',
    kind: 'street',
    width: 9,
    points: [
      { x: -160, z: 128 },
      { x: 0, z: 128 },
      { x: 160, z: 128 },
    ],
  },
];

export interface SignalizedIntersectionDef {
  id: string;
  x: number;
  z: number;
  halfSpanNS: number;
  halfSpanEW: number;
}

// 18 Signalized Intersections (central corner is (0, 0))
export const SIGNALIZED_INTERSECTIONS: SignalizedIntersectionDef[] = [
  { id: 'ix_0', x: 0, z: 0, halfSpanNS: 6.2, halfSpanEW: 6.2 },
  { id: 'ix_1', x: -64, z: 0, halfSpanNS: 4.8, halfSpanEW: 6.2 },
  { id: 'ix_2', x: 64, z: 0, halfSpanNS: 4.8, halfSpanEW: 6.2 },
  { id: 'ix_3', x: 0, z: -64, halfSpanNS: 6.2, halfSpanEW: 4.8 },
  { id: 'ix_4', x: 0, z: 64, halfSpanNS: 6.2, halfSpanEW: 4.8 },
  { id: 'ix_5', x: -64, z: -64, halfSpanNS: 4.8, halfSpanEW: 4.8 },
  { id: 'ix_6', x: 64, z: -64, halfSpanNS: 4.8, halfSpanEW: 4.8 },
  { id: 'ix_7', x: -64, z: 64, halfSpanNS: 4.8, halfSpanEW: 4.8 },
  { id: 'ix_8', x: 64, z: 64, halfSpanNS: 4.8, halfSpanEW: 4.8 },
  { id: 'ix_9', x: 0, z: -128, halfSpanNS: 6.2, halfSpanEW: 4.8 },
  { id: 'ix_10', x: 0, z: 128, halfSpanNS: 6.2, halfSpanEW: 4.8 },
  { id: 'ix_11', x: -64, z: -128, halfSpanNS: 4.8, halfSpanEW: 4.8 },
  { id: 'ix_12', x: 64, z: -128, halfSpanNS: 4.8, halfSpanEW: 4.8 },
  { id: 'ix_13', x: -64, z: 128, halfSpanNS: 4.8, halfSpanEW: 4.8 },
  { id: 'ix_14', x: 64, z: 128, halfSpanNS: 4.8, halfSpanEW: 4.8 },
  { id: 'ix_15', x: -128, z: 0, halfSpanNS: 4.8, halfSpanEW: 6.2 },
  { id: 'ix_16', x: 128, z: 0, halfSpanNS: 4.8, halfSpanEW: 6.2 },
  { id: 'ix_17', x: 128, z: 64, halfSpanNS: 4.8, halfSpanEW: 4.8 },
];

export interface BusStopDef {
  id: string;
  x: number;
  z: number;
  rotY: number;
}

// 18 Bus Stops along the avenues & cross streets
export const BUS_STOPS: BusStopDef[] = [
  { id: 'bs_0', x: 18, z: -8.6, rotY: 0 },
  { id: 'bs_1', x: -22, z: 8.6, rotY: Math.PI },
  { id: 'bs_2', x: 8.6, z: 22, rotY: Math.PI * 0.5 },
  { id: 'bs_3', x: -8.6, z: -22, rotY: -Math.PI * 0.5 },
  { id: 'bs_4', x: -42, z: -8.6, rotY: 0 },
  { id: 'bs_5', x: 42, z: 8.6, rotY: Math.PI },
  { id: 'bs_6', x: -84, z: -8.6, rotY: 0 },
  { id: 'bs_7', x: 84, z: 8.6, rotY: Math.PI },
  { id: 'bs_8', x: 18, z: -71, rotY: 0 },
  { id: 'bs_9', x: -18, z: 71, rotY: Math.PI },
  { id: 'bs_10', x: 71, z: 22, rotY: Math.PI * 0.5 },
  { id: 'bs_11', x: -71, z: -22, rotY: -Math.PI * 0.5 },
  { id: 'bs_12', x: 46, z: -71, rotY: 0 },
  { id: 'bs_13', x: -46, z: 71, rotY: Math.PI },
  { id: 'bs_14', x: 105, z: -8.6, rotY: 0 },
  { id: 'bs_15', x: -105, z: 8.6, rotY: Math.PI },
  { id: 'bs_16', x: 18, z: -135, rotY: 0 },
  { id: 'bs_17', x: -18, z: 135, rotY: Math.PI },
];

export const METRO_DOOR_QUEUE_LANES: { localX: number; localZ: number }[] = [
  { localX: -3.2, localZ: -8.2 },
  { localX: -3.2, localZ: -4.2 },
  { localX: -3.2, localZ: 4.2 },
  { localX: -3.2, localZ: 8.2 },
  { localX: -4.6, localZ: -12.2 },
  { localX: -4.6, localZ: -6.4 },
  { localX: -4.6, localZ: 6.4 },
  { localX: -4.6, localZ: 12.2 },
];

export interface GangTerritoryDef {
  id: string;
  districtId: 'D1' | 'D8';
  anchorX: number;
  anchorZ: number;
  crewSize: number;
  patrolPoints: { x: number; z: number }[];
}

// 4 crews * 5 = 20 gang members (104 + 72 + 54 + 64 + 20 = 314 exact city cap!)
export const GANG_TERRITORIES: GangTerritoryDef[] = [
  {
    id: 'crew_d1_corner',
    districtId: 'D1',
    anchorX: -26,
    anchorZ: 28,
    crewSize: 5,
    patrolPoints: [
      { x: -26, z: 28 },
      { x: -34, z: 22 },
      { x: -24, z: 18 },
    ],
  },
  {
    id: 'crew_d1_arcade',
    districtId: 'D1',
    anchorX: 38,
    anchorZ: -38,
    crewSize: 5,
    patrolPoints: [
      { x: 38, z: -38 },
      { x: 46, z: -32 },
      { x: 32, z: -26 },
    ],
  },
  {
    id: 'crew_d1_south',
    districtId: 'D1',
    anchorX: -44,
    anchorZ: -44,
    crewSize: 5,
    patrolPoints: [
      { x: -44, z: -44 },
      { x: -52, z: -38 },
      { x: -36, z: -50 },
    ],
  },
  {
    id: 'crew_d8_quay',
    districtId: 'D8',
    anchorX: 38,
    anchorZ: 42,
    crewSize: 5,
    patrolPoints: [
      { x: 38, z: 42 },
      { x: 48, z: 36 },
      { x: 30, z: 48 },
    ],
  },
];

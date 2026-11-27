import * as THREE from 'three';

export interface FpsRayTarget {
  id: string;
  kind: 'world' | 'npc';
  agentId?: string;
  bounds: THREE.Box3;
}

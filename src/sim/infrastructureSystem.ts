export interface IntersectionSignalState {
  pedCrossNS: boolean;
  pedCrossEW: boolean;
}

export function getIntersectionSignal(
  ix: { x: number; z: number },
  elapsed: number
): IntersectionSignalState {
  const offset = Math.abs(ix.x * 0.03 + ix.z * 0.05);
  const cycle = (((elapsed + offset) % 16) + 16) % 16;
  return {
    pedCrossNS: cycle < 7.2,
    pedCrossEW: cycle >= 8.0 && cycle < 15.2,
  };
}

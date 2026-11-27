# CHARACTER ENGINE — Studio packet (Lotty directive, Nov 26, 2026)

## The simulation (his language)
In this simulation, the people are the city. One street corner and one room,
and a crowd living in them: walking, sitting, standing at the strap, working,
talking. Faces and clothes read as real — smooth, PS2-soul rendering where the
SHADING does the work, never the polygon count. And every person is somebody:
at the moment they appear in the world they are given a face, a fabric, and a
voice, and they keep all three for life.

## Builder's Notes (machine layer)
- Files in this pack: src/sim/humanCharacter.ts, src/sim/pedestrianSystem.ts,
  src/sim/textures.ts (copied byte-identical from full-island-engine main).
- FROZEN: createRiggedHuman / applyHumanPose signatures and the HumanRig
  shape. textures.ts is ADDITIVE ONLY (new maps/presets, no renames).
- Spawn identity: each agent gets { faceId, fabricId, voiceSeed } at spawn,
  stored on the agent record, never re-rolled. (voiceSeed feeds the sound
  engine's per-civilian voice law.)
- FILES BACK (two, this job only): humanCharacter.ts + pedestrianSystem.ts.
- Frame-cost report at the 314-agent city cap is REQUIRED.
- Proof stills: one face close-up, one crowd wide shot, one night street.
- 3-line report: what changed, frame cost, anything outside the two files
  (should be nothing).

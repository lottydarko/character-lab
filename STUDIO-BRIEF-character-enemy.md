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
# ENEMY ENGINE — Studio packet (Lotty directive, Nov 26, 2026)

## The simulation (his language)
In this simulation, the city has teeth. Two enemy families, one engine: the
undead, who shamble and lunge and press in hordes — and hostile crews, gunmen
who fight with the same weapon the player carries. Being seen builds slowly:
a "?" that fills while you are watched and drains when the sight-line breaks.
And the city breathes — intense things are rare and never stack back-to-back.

## Builder's Notes (machine layer)
- Files in this pack: src/sim/zombieSystem.ts (the undead), src/sim/crimeDirector.ts
  + src/sim/worldEventBus.ts (crew events — REFERENCE, do not rewrite),
  src/sim/sharedWeapon.ts (the one weapon contract — do not fork it).
- Detection law: "?" fills in view, drains on line-of-sight break; full
  detection starts the chase; chase ends on LOS + distance + cooldown.
- Intensity spread law: severity and frequency trade off; one apex event at
  a time, enforced through worldEventBus.
- FILE BACK (one): zombieSystem.ts. Crew combat hooks are specified in the
  report, not written into crimeDirector.ts in this job.
- Do not touch: physics.ts, fpsWeaponView.ts, pedestrianSystem.ts.
- Perf: all enemies live inside the 314-agent city cap; report frame cost.
- Proof stills: horde street, lunge frame, gunman at cover.
- 3-line report: what changed, frame cost, anything outside zombieSystem.ts
  (should be nothing).

MERGED (Lotty, Nov 26, 2026): character + enemy creation is ONE job, one app, one session — they share the human rig; enemies are characters in this engine. This combined brief supersedes the two separate briefs in this pack.
FILES BACK (three, merged job): humanCharacter.ts + pedestrianSystem.ts + zombieSystem.ts.

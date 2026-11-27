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

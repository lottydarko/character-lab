# STUDIO BRIEF — THE JOIN: New Bodies for the Civil Simulator

## The simulation (what this is in the world)

Kaluga's people have been walking the city in placeholder flesh — procedural bodies the engine grew in code. Their real bodies are finished now: fifty men and women, made one by one, each with a face, a build, a height, a skin. They are in this repository, waiting in `models/makehuman/`, with a manifest that says who each one is.

Patch the civil simulator so the city is populated by THESE people. Retire the old procedural bodies — remove them, do not leave them spawning anywhere. Everything else about a citizen's life stays exactly as it was: the same behavior, the same spawn points, the same routes, the same classes, the same crimes, the same deaths. Only the flesh changes. A clerk is still a clerk, a robber still robs, the gang still gathers on the same corners — they just finally look like people.

When a citizen spawns, the city assigns them one of the fifty bodies — by class and district, the heavy frames to the docks and the mob, the slight ones to the students — and that body is theirs for life, the way their face and voice already are.

## Builder's Notes (machine precision — follow exactly)

**Assets in this repo (use them, they are the point):**
- `models/makehuman/citizen-001-rigged.glb` + `citizen-002.glb` … `citizen-050.glb` — 50 rigged bodies (MPFB default rig, 163 bones, meters, CC0), each with its own procedural skin material.
- `models/makehuman/body-pool-manifest.json` — {bodyId, file, gender, ageBand, ancestry, build, heightM, skinHex} for all 50. Body assignment reads THIS file's data (embed it as a typed table in code).

**Files you may change (files back = 2):**
- `src/sim/humanCharacter.ts` — the body source: replace the procedural body construction inside the rig factory with loading/pooling the GLB bodies, behind the EXISTING rig interface.
- `src/sim/pedestrianSystem.ts` — spawn-time body assignment from the manifest (class/district-weighted), kept for the agent's life.

**Reference-only (read, never edit):** `src/sim/sharedWeapon.ts`, `src/sim/crimeDirector.ts`, `src/sim/worldEventBus.ts`, `src/sim/zombieSystem.ts` (zombies keep their own zombie.glb — the dead are not part of the civil simulator and do not change).

**Frozen (do not touch, do not re-signature):**
- `createRiggedHuman`, `applyHumanPose`, `HumanRig` — the pose/behavior layer must run UNCHANGED on the new bodies. The GLB skeleton (MPFB bone names) is adapted to the rig interface inside humanCharacter.ts (a bone-mapping/adapter layer); no caller of the rig may need to know bodies changed.
- ALL behavior: spawn points, routes, schedules, class logic, gang/crime behavior, detection, fire logic, speeds, heights used by gameplay (eye height etc. must come from the assigned body's heightM so a 1.56 m babushka and a 1.95 m enforcer truly differ).
- All existing exports of both files.

**Build requirements:**
1. **Load once, clone per agent.** The 50 GLBs load once at startup; agents clone from the loaded pool (shared geometry/materials where the engine allows). Never load a GLB per spawn.
2. **Assignment:** on spawn, pick bodyId weighted by the agent's class and district (manifest build/ageBand/gender fields): workers/dock/mob favor heavy builds, students favor young/slim, elders get elder bodies. An agent keeps its bodyId for life (store it on the agent next to faceId/fabricId/voiceSeed).
3. **Old bodies OUT:** the procedural body construction is removed, not left as a fallback. If a GLB fails to load, log it and use another pool body — never the old procedural mesh.
4. **Poses must land:** every existing pose (stand, walk, seated, standing_strap, worker_desk, and the rest of the current pose set) must read correctly on the new skeletons — no T-pose leakage, no broken shoulders. The adapter is where this is won or lost.
5. **Cost law:** report frame cost with the full 314-agent population active, bodies visible. If cloning 50 unique skinned meshes is too heavy, say so in the report with the measured number — do not silently cut the population.

**Proof required (your report back):**
- Day stills: a street crowd (mixed bodies, mixed heights), a bus stop with seated + standing_strap citizens, one worker at a desk, one gang corner — all new bodies.
- A 3-line report: the bone-mapping approach, the assignment weights you used, the measured frame cost at cap.

**Never:** behavior changes, spawn-point changes, new classes, edits to reference-only files, keeping the procedural bodies as an option, placeholder or proxy meshes.

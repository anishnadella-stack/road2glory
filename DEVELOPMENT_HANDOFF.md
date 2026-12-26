# Road to Glory — Development Handoff (current: v52, Dec 26 2026; sections below are newest first, then the v16 base audit)

This file records the state of the master franchise/career redevelopment prompt: what works now, what is partly done, what is missing, and what the next session should build first. Every item marked **Done** was exercised by an automated browser or Node test (see "Testing").

## v52 (Dec 26, 2026): throwing form + handedness, pressure meter, performance pass
- **Mirror (read this before touching asymmetric poses):** P3D/FIELD3D map game (x, y, z-up) → three (x, z, y) (det −1). The 3D image is the mirror of the game plane; texts are pre-flipped. So the ANATOMICAL right limb on screen is the game's +y rig ('L' bones). `bh` (ball arm) = `lefty ? right : !right`; `Vb` mirrors the −y-authored ball-arm poses onto +y for right-handers; `hS = lefty ? 1 : -1` (+1 = ball arm on the −y rig) drives twist / hips / stride / carriage. The P3D ball rides `lefty ? handR : handL`. The kick-drill leg is now 'L' (anatomical right). Other older `right`-keyed poses (celebrations, 3-point stance, peanut punch) are still on the anatomical left; they are symmetric enough that nobody reads them as wrong.
- **Handedness data:** `mkP` now copies `lefty` (it was dropped, so a created lefty never reached the field). `LEFTY_QB` + `lefKey()` (engine) flag roster lefties by name in `rosterFor`.
- **Throw form (anim3d):** throw timeline `thrT = S.t − S.pass.t0`; `load` = the user charge. Phases:
  - load: twist −0.55·hS, hips −0.28·hS, elbow up, front arm at the target;
  - release (0–0.1 s): twist → +0.5·hS, hips lead to +0.42·hS by 0.08 s, stride foot +0.27 / back −0.16;
  - follow-through (to 0.5 s): ball arm across to the opposite hip, front arm tucks.
  - Pose blend rates go to 38 / 30 during the motion. Twist and hips are smoothed (`sm.tw`, `sm.hipY`).
  - AI QBs: the ready carriage plus a −0.22·hS pocket twist, then the same release.
- **Meter:** `meterZone(S)` → `{lo, hi, mid, perfect, k, press, wx}`:
  - `press` = pulse.v × (road 1 / home 0.4);
  - `wx` = rain 0.22 / snow 0.27 / fog 0.08, plus wind over 12 mph at 0.01 per mph (max 0.14);
  - `k` = clamp(1 − 0.42·press − wx, 0.45, 1).
  - The zone is stored on `S.qbCharge.z` at charge start; `meterGrade(m, Z)`; the HUD draws Z and a "CROWD PRESSURE / WEATHER · TIGHT WINDOW" line.
- **Render interpolation:** `RN.ipSnap(S)` before each step; `RN.ipRun(S, acc/DT, fn)` lerps S.P + ball, runs follow/draw, then restores. Jumps over 1.5 yd are skipped; the object must have been snapped exactly one step earlier. Wired into match, practice, tutorial and fr_play. Not used in mp (the guest draws host state) or replays. `RN.ipOff = true` disables it.
- **FIELD3D:**
  - The chain tube is rebuilt only when the rods move (key from cm-rounded ends).
  - The props shadow map has `autoUpdate=false`. `needsUpdate` is set on `shDirty` (build, light change, chain, pylon motion, down box, visibility, shadow toggle) or for the ribbons at ≥50 ms and ≥3 frames.
  - The castShadow traverse runs only when shadows toggle.
  - `govCap()`: in Auto, the DPR follows `P3D.gov.q` (9 / 1.5 / 1.25 / 1).
  - Counters: `chainBuilds`, `shPasses`.
- **Idle loops:**
  - TOUCH runs its rAF only while `active` (`loop()` is started from apply).
  - The P3D watchdog is a 250 ms timeout (its layer lives inside the canvas's parent, so a hidden screen hides it immediately anyway).
- **Visibility (main.js):** a hidden tab pauses a live career play (`MATCH.pause`) and suspends `AUDIO.ctx` and speechSynthesis; both resume on return.
- **Pause between plays:** `MATCH._live` is true while the realtime loop runs. `idlePauseHook()` (installed once, from run()) pauses on Escape when the match screen is up and no loop, replay, celebration, presnap or modal is showing. The touch ❚❚ sends Escape.
- **Mobile:** `.gfx-adv .btn` has a 38×30 px minimum (mobile38 flagged the 4 / 8 / 12 and 60 / 30 choices).
- **Audio:** `AUDIO.play` drops the same sound inside 35 ms (tackle / pop / catch) or 120 ms (others) unless it is ≥0.3 louder.
- **Touch:** tap-to-throw releases at (Z.lo+Z.mid)/2 of the live zone, by polling at 15 ms with a 1.2 s cap. The labels say "green zone".
- **Tutorial:** the scramble step uses K('V') (relabelled SLIDE on touch). The pitch step uses `play:'option'` → speedopt. The dance twist was restored (it had been swallowed by a comment).
- **Audit results (measured here; SwiftShader, so GPU time is not meaningful; counts and JS timings are):**
  - Engine: ≈0.2 ms per 120 Hz step with 22 players.
  - Animation: ≈0.05 ms per pose.
  - P3D JS outside GL: ≈2 ms/frame.
  - Listeners were stable over 3 games (58–59).
  - Heap after GC: flat (35.6 MB).
  - Three geometries: flat (30–46). WebGL contexts: flat (3).
  - Intervals: 1 (the audio scheduler).
  - So no AI throttling or spatial partitioning was needed (collide is 22² trivially).
  - Remaining big-ticket item: players cost ≈200 draw calls/frame (≈10 meshes × 22 plus the shadow pass). Merging per-player meshes is the next win, but it is a model-pipeline change.
- **Tests:**
  - tests/browser/v52.py ('v52-browser').
  - mtut38 drives the accuracy meter (holds until the zone) and SLIDE → 'down'.
  - Benchmarks: tests/browser/cpu52.py (per-frame work: steps, poses, draw calls, shadow passes, clones) and leak52.py (listeners, rAF/s, intervals, heap after GC, GL objects across menu → game → hub cycles); usage PORT LABEL.

## v51 (Dec 26, 2026): battle input flush, accuracy meter, turnover camera flip
- **practice.js:** `IN.flush()` after the first `stepPlay` each frame, as match/tutorial/mp/fr_play already did. This was the root cause of the stuck meter, the straight-up 0-power lob and the phantom SPACE hurdle in position battles (the v50 pocket-QB guard stays as a realism rule).
- **Meter (engine):** `QB_METER {T:0.9, lo:0.6, hi:0.84, mid:0.72, perfect:0.045}` and `meterGrade(m)`. A user release calls `throwPass(S, qb, tgt, null, lead, {meter:m})`: power (arc) comes from the distance (0.82 → 0.5), and the meter only adds error (perfect ×0.72; a miss adds 2.5 + 38·miss degrees of sigma plus a horizontal speed bias of −/+ for early/late). Wobble is computed before the meter error. `S.lastMeter/lastGrade`; the HUD shows a green zone plus a perfect notch. Tutorial step: release in the green. AI calls are unchanged.
- **Camera (RN.follow):** per play, `_tDir` = −1 while team D carries in a scrimmage play (else `S.camDir`). A change starts `_flip`: 1.2 s smoothstep orbit of π around (fx, fy·0.75) at the current back distance, +2.2 yd crane rise, springs bypassed during the swing. Not applied under a camera override (replays) or in mp.
- **Tests:** tests/browser/v51.py ('v51-browser'): a real-keyboard QB battle (meter fills, no hurdle, spiral, rep 2 fresh charge), accuracy spread with the same arc, flip smoothness/direction/hold/flip-back.

## v50 (Dec 25, 2026): pocket-QB hurdle fix
- In `userCarrier`, SPACE → hurdle is skipped for a QB in a scrimmage play who hasn't thrown and is behind LOS + 0.5. The v48 snap delay (0.5 s + shotgun flight ~0.35 s) meant a second tap landed as he caught the snap and launched him with the ball. v46.js gained 2 checks (double-tap timings, scrambler can still hurdle).

## v49 (Dec 25, 2026): field realism overhaul (js/field3d.js, FIELD3D)
- **Root cause of the flat look:** the field was solid-colour 2D polygons (one flat green per 5-yd stripe) plus a tiling 2D grass pattern and canvas-stroked lines/text, with no material or light response.
- **Architecture:** a second, offscreen WebGLRenderer, with a camera identical to `P3D.camera` (RN.cam mapping) and a mirrored world group (game coords). The renderer draws twice per frame and each result goes into the 2D canvas with `drawImage`:
  - `FIELD3D.ground(S, M)` replaces the stripes/lines/numbers/crest/end-zone block in `RN.draw` (before the stands);
  - `FIELD3D.props(S, M)` replaces `posts40` (after the stands/atmos, before the players).
  - Everything else (LOS/first-down lines, routes, agents, players, HUD) is unchanged, so layering and gameplay are untouched.
- **Ground:** a single plane over `ext` (field + border + team areas; inside a track if there is one). `ShaderMaterial` (VS/FS in the file) with:
  - stripes: view-dependent sheen `V.x·band` plus constant contrast;
  - colour: macro fbm variation, desaturation ×0.86;
  - blades: fibre noise faded by `fwidth`, plus a 3-layer parallax blade field when the screen footprint is small (tier ≥ 2);
  - wear masks: hashes, goal mouths, LOS;
  - layers: dynamic wear canvas (`wear()` stamps divots on hard decelerations and new downs) and the paint texture (`markTex`, 30 px/yd at tier 3, 18 otherwise; mipmaps + max anisotropy), mottled by the blades;
  - lighting: Lambert from `uSun` + hemisphere, small spec, no tone mapping (exact team colours), presets day/night/flat/dome.
- **Props:** 8 pylons (corners, +0.056 yd outside the lines, spring tilt on contact), goalposts (`PHY.BAR`, `POST_HALF`, gooseneck tube, pads, ribbons), chain rods/chain/down card following the 2D chain agents (now standing at HW + 2.35/2.85), benches/coolers/trunks at HW + 6.7 between the 30s. Shadows via `ShadowMaterial` catcher (tier ≥ 2).
- **Rebuilds:** on `matchKey(M)` change, the markings and wear textures are re-created (fixed-size GPU storage: re-using a texture with a new canvas kept the old image).
- **Fallbacks and quality:** `active()` is false for Classic 2D, software GL on Auto, and after a fault (logged; the 2D field takes over). `tier()` sets texture/detail/shadows/DPR.
- **Tests:** tests/browser/v49.py, desktop + phone ('v49-browser'). stadium40 allow-list += field3d.js. Known pre-existing flake: scen32 checks 14/15 (rare unseeded coverage exits; same rate on the v45 engine).

## v48 (Dec 25, 2026): throw-meter fix, commentary queue, snap timing, animation lifecycle
- **Throw meter (engine):** `stepPlay` clears `S.qbCharge` when the play isn't live, the pass is thrown, the charger (`qbCharge.by`) lost the ball, is down, or is past the LOS. A held digit starts a charge when none is running (`inp.d`), so a key held through the snap counts.
- **Booth queue (booth.js):** `say()` starts at once when idle. Otherwise pri ≥ 2 lines are queued (sorted by pri, max 2, deduped by text or category, `supersede` replaces the same tag). `start()` uses `AUDIO.speakNow(..., onEnd)`, a hardEnd fallback, and a 0.28 s gap. `pump()` drops stale lines (another play, or older than 3.5 s / 6 s for pri 3). `newPlay()` runs on each new S in `live()`. `invalidate('score')` runs on penalty results and overturned reviews. `hush()` is the only cut: the snap count, and `AUDIO.silenceBeds` on game exit. `AUDIO.say` in a game routes to `BOOTH.say` (refs: pri 3 for penalties/reviews, else 2). Score lines are tagged 'score'; countdown lines are 'count' with supersede.
- **Snap (engine preSnap):** user QB SPACE sets `S.snapCall`, and `S.snapDue = t + SNAP_DELAY (0.5)`. `doSnap` refuses a second call. BOOTH sends the count on `snapCall` (it skips the opening call on a quick snap). Touch SNAP and the pad send Space.
- **Lifecycle (engine dead phase):** airborne players keep integrating z/vz; `landFall` applies the fall pose on landing; belly skid 11 yd/s², runners coast at 7.5 yd/s², down players 30. `S.animBusy`, `S.settledT`, `S.settled` (or `deadT > ANIM_CAP 2.2`). `S.over` needs hold + settled. MATCH shows banner/ref signal only when settled. `endPlay` gives an airborne diver `landFall` instead of an immediate fall.
- **Tests:** v46.js now 79 checks (meter, queue, snap timing, lifecycle). v43.js and scoring.js updated to the queue semantics.

## v47 (Dec 25, 2026): real slide and context dives
- **Slide (special.js voluntaryDown):** a QB moving > 2.2 yd/s slides. Pose 'slide' (celebrate.js CFG slide/slideUp, REC slide; anim3d lie 'slide' leans back with the lead leg out and the trail leg tucked). `p.slideA` decelerates him over 2–3 yd in the dead-ball loop (engine). The spot is still the slide start (endPlay unchanged).
- **Dives (engine):** `diveNeed()` picks reach / oob / dive (reach: < 3.5 yd to the goal or < 3 yd to `firstDownX`; oob: < 3.5 yd from the sideline with `setup.clockOut`, or a human already moving out). `carrierDive()`: vz 2.6, moveT 0.5, moveCD 1. `endMove` spots reach at +0.7 and other dives at +0.4, or OOB if he lands out. A reach scores when `x + 0.7` breaks the plane. `aiDive()` for AI carriers: tackler within 1.7, one decision per situation, oob 80% / reach 55–80% by AWR. AI jukes/trucks no longer overwrite a dive.
- **Dive animation (anim3d):** pitch 0.55 → 1.3 over 0.32 s, pelvis low, legs straight behind. A reach puts the ball arm overhead in the body frame (Superman) with the off hand down to break the fall; plain/sideline dives keep the ball tucked.
- **Tests:** v46.js +12 checks (slide distance + spot, no slide when still, reach TD, reach spot past the pads, sideline dive → OOB, plain dive, AI reach + AI sideline dive, key bindings).

## v46 (Dec 25, 2026): recorded crowd, QB cadence, breakaway calls, foul close-ups, pylon cam, play action, hat ceremony, fixes
- **Crowd (js/crowd.js):** `loadRec()` loads `js/assets/crowd_bed.mp3` (8.2 s seamless loop), `crowd_cheer1.mp3` and `crowd_cheer2.mp3`. These were cut from the user-supplied Pixabay stadium clip with the bed/cheer level ratio kept; flat builds have them at the root. Two bed copies run at rates 1.0 and 0.963. `recCheer()` caps live cheers at 2 (no stacking), dips the bed to 0.4 while a cheer plays, and builds ooh/groan/boo/away variants from rate ramps and a lowpass. `tick()` drives the bed even before the synth bank is ready. Synth murmur and yells are skipped while the recording is in; claps and boos remain. If loading fails, the v45 synth crowd runs unchanged.
- **Cadence + countdown (BOOTH.live, called each frame from MATCH):** cadence words go through `AUDIO.cadence()` (a second voice; far mic for the opponent's QB). For the AI they are timed backwards from `S.snapAt`; for a human QB the snap word fires on the snap. Cadence never talks over a booth line of priority > 1. Pref `cadence` (default on) sits under the PA/speech setting. Breakaway countdown: at most 32 yd out, ≥12 yd gained, speed > 5.5, no defender within 3.2 yd ahead. It calls the 30/20/10, then "the 5… he's going all the way". `S._countdown` makes the TD call short. New line banks: tdHuge, tdAfterCount, wow, wowTD, contestedTD, pick6Long. New facts: tipCatch, contested, counted.
- **Replays (js/replay.js):** `record()` marks 'foul' events (the fouler's spot). `foulFocus(rec)` gives two slow looks (TIGHT + SIDELINE) at the spot, tagged "🚩 NAME · #num". Non-highlights skip the full-play shot. The match plays it instead of the normal replay when a flag exists. RN: an override with `spot` and no `place` frames the spot. Pylon cam: non-scores ending inside the 9 get a pylon shot 45% of the time, and long TDs sometimes get a second, closer one. `pylonLook()` (30%, decided once per play) makes a goal-line stop worth a replay.
- **Play action (anim3d.js, render only):** QB ball and off hands reach the RB's belly, synced to his distance and the mesh moment, then pull to the hip. The RB opens a handoff pocket before the mesh. `fakeT`/`fakeDur` (1.5 s) are set at mesh time (engine, presentation only) so he carries out the fake.
- **Hat ceremony (js/hat3d.js, HAT3D):** inherits GYM3D (player, pose solver, helpers). Seated pose, draped table and school backdrop, procedural caps (crown, front logo patch, curved bill, band). Timeline covers commit (look, hover/tease, grab, lift, on, celebrate) and flip (old cap on head → off → set aside → pick). Caption, Skip, crowd reaction. Used by Signing Day and the recruiting-tab Commit (re-dispatches the commit after the ceremony). Calls back immediately when 3D is unavailable.
- **Fixes:** career setups carry `career: true`, and `catchMeter` gives no QB ownership in career. Battle reps: removed the practice offense rule that froze defenders and disabled tackles; HB goal 4 → 3 of 8. Controls: E = dive (QB too), V = slide/give up, C still dives; carrier juke right is → only. Touch DIVE → KeyE, QB "SLIDE" → KeyV, touch juke sends arrows.
- **Tests:** tests/node/ui/v46.js (31 checks: 50/50 ownership, cadence order/mics/priority/pref, countdown on/off, signature calls, foul focus/shots/window, pylon odds, live battle reps). tests/browser/v46.py, desktop + phone: recorded crowd (silent in menus, bed rises, cheer dips the bed, no stacking, silence), ceremony (commit + flip, cap on head, old cap set down, cleanup, Skip, recruiting-tab commit). v45.py's crowd check accepts the recorded cheer.

## v45 (Dec 25, 2026): realistic helmet, strength facility + drill animations, Settings section, stadium crowd + menu music
- **js/helmet.js — `HELMET`**: original procedural helmet replaces the template's helmet / masks / chin cup / straps / visor at load (`PM.parts`, `PM.parts1`), so every view uses it. Proportions from the user's NFL shell scan (3MF): length 1.285 x width, crown-to-jaw 1.095 x width, width held to the jaw, rear edge above the jaw flaps, facemask lower bars ~0.14 x width ahead of the brow; shell ~1.63 x head width. Parts: shell (UVs keep the stripe on the centre line; side decal still projected by `helmetMat`), `hpad` (inner padding, rubber rim, ear holes), `mask0-2` (elliptical wrap-around tube bars + side rails + clips; open / hybrid / cage), chin cup, 4-point straps, visor. Rigid to the head bone; morph targets carry the template's head-height morphs. Customization adds facemask colour (`maskC`) and chin-strap colour (`strapC`).
- **js/gym3d.js — `GYM3D`**: weight-room lifts (bench, squat, deadlift, clean, tire, sled, carry, box jumps, battle ropes) run in a 3D strength facility on their own host canvas (`#gymCv`, `P3D.host`) instead of the football field. Facility per level, modeled on the user's references: HS (drop ceiling + fluorescent panels, block walls, dark speckled rubber, racks with mascot header signs), college (long hall, arched trusses lit in the team colour, black turf runway with the school name, glass above), NFL (bright performance center, green turf strip, logo platforms, mezzanine cardio deck). Racks: charcoal uprights, team-colour crossmembers, J-hooks, storage horns with black bumpers; logo platforms; dumbbell racks; benches; plyo boxes. Lettering is drawn mirrored because the 3D world is mirrored.
  Each lift has its own procedural animation on the real skeleton (`GYM3D.pose`: framed pelvis / spine / chest / head + two-bone IK for arms and legs), driven only by the ARCADE state (`st`), and the equipment moves with it (the bar is placed from the posed grip points; sled / carry travel the runway; tire rotates about its far edge with the hands on the rim; ropes ripple). Camera per lift. **Gym apparel** (`p.kit = 'gym'` in `PM.instance`): training tee painted on the body + `teeHem` shell, pants mesh as shorts, bare shins, trainers, no helmet / pads.
- **Position drills on the field** (`DRILL3D`): QB accuracy (drop + throw at a target net), WR gauntlet (balls from both sides, hands reach and catch — `t_catch` now exposes `st.balls`, display only), K ladder (approach, plant, kicking-leg swing via `p.kickT` in anim3d, ball at the posts), DE bag (shoulder hits on a bag), LB read & react / CB mirror (steps in the called direction from an athletic base); outdoor practice field. Combine drills unchanged.
- **Settings section**: `RTGUI.GROUPS` gains `settings` (⚙) holding the `save` tab; categories Gameplay / Audio / Graphics / Controls / Career / Data & saves with sticky category chips (`UI.prefsParts`).
- **js/crowd.js — `CROWD`**: the noise-bed crowd (the "ocean", which also hissed under the menus) is gone. A voice bank of synthesized human voices (glottal source + formants: talk, cheer, woo, hey, boo, aww, ooh, chant syllables) and claps is generated in idle slices; the crowd is hundreds of grains: murmur by ambient level, excitement that rises fast and decays per event, applause tails, boos, groans, oohs, DEE-FENSE chants, a distant panned away section; venue density by level; commentary ducks the crowd. Silent outside games.
- **js/music.js — `MUSIC`**: original procedural soundtrack (7 tracks, moods menu / career / custom / training / post), crossfades on bar lines, rotates ~90 s, keeps playing across tabs, fades out for games and returns after; Music slider + mute in the mixer (persisted).
- Tests: tests/browser/v45.py (`v45-browser`). Gameplay, physics, ratings, AI, arcade scoring and progression unchanged.

## v44 (Dec 25, 2026): performance, Graphics & Performance settings, bug audit
- **Franchise / league sim, bit-identical results** (seeded hash check over 600 simulated games): `FR.depth` buckets the roster in one pass and partitions without double filtering; `FR.unitR(t, D)` / `FR.starters(t, D)` reuse the depth chart already built for the game; `PEN.simFouls` caches the per-level foul list; `PEN.teamDisc` memoized. 600 games: ~1.8 s → ~1.28 s (−30%) in Node on this machine.
- **js/gfx.js — `GFX`**: presets Auto / Ultra / High / Medium / Low / Classic 2D mapped onto the existing `PREFS.d.models` switch (Ultra = High + up to 2.5x pixels + 4096 shadow map); advanced overrides: shadows (off / on / high-res), detailed players (0–22), stadium detail (`RN.vq` override), crowd animation, effects (glows / haze), anti-aliasing (renderer created with it; applies after reload), resolution scale (multiplies both the 2D field canvas and the 3D layer pixel ratio), FPS cap (skips drawing frames only; the match loop's fixed physics step is unchanged), FPS counter (`#fpsMeter`, shows 3D JS ms). Stored per device class (`rtg_gfx_pc` / `rtg_gfx_mobile`); first run adopts the old setting; Restore defaults → recommended preset. Recommendation: no WebGL → 2D, software GL → Low, phones Medium / High (never forced to Low), desktops High / Ultra. Nothing changes settings mid-match (the Auto governor still adapts detail tiers, as before).
- **Benchmarks** (tests/browser/perf44.py; SwiftShader software GL, so 3D numbers are GPU-bound and far slower than real hardware — compare relative only): v43 vs v44 at 1366x768 are within noise for every preset (e.g. Classic 2D 23.0 → 19.1 ms mean frame; 3D JS per frame 5–10 ms in both); 70% resolution on Medium cut the software-GL frame from ~601 to ~517 ms.
- **Bugs fixed:** delayed commentary colour lines could speak after leaving a game (now dropped unless their match is current); every touchdown call names the score (a random line could omit it); cinematic stage clip region flagged by layout checks. The old v38 phone perf probe (mperf38.py) no longer reaches a live play (stale flow) — superseded by perf44.py.
- Tests: tests/node/visual/gfx44.js (core `gfx`). No changes to physics, ratings, AI, rules, franchise / cap / draft / trade logic or progression.

## v43 (Dec 25, 2026): realistic player presentation, full customization, crowd audio, commentary booth
- **Portraits are always the 3D model** (`P3D.portrait`) wherever WebGL exists, including Classic 2D graphics mode; big pictures (size > 110) render at 480×576 with an extra warm fill light. The SVG bust is only the no-WebGL fallback (and coaches / executives). Cache key includes `APPEAR.lookKey` and lefty.
- **Career look in the save — `C.player.look`** `{v, hand, skinI, hairC, hair, beard, visor, visorC, sleeve, gloves, cleat, fm, tat, tatSide, tatSeed, towel, band, socksHigh, eyeBlack, morph{face + build}}` plus profile fields `homeState, hsName, hsMascot`. `APPEAR.careerLook(seed)` (career player's seed only) wins over the device override; `APPEAR.merge` maps indices to colours; `APPEAR.bump()` drops every cached look / portrait / model. Old saves without `look` are unchanged. `PM.weights` applies `A.morph` (visual morphs only); `A.fm` picks the facemask mesh.
- **js/custom.js — `CUSTOM`** (css/custom.css): PLAYER INFO / APPEARANCE / EQUIPMENT / UNIFORM tabs, live 3D model via `P3D.liveDraw(canvas, spec)` (persistent rig, rendered to an offscreen target and copied into a 2D canvas; drag rotate, wheel / pinch / buttons zoom, FACE / BODY), profile card, Restore defaults, Cancel confirms unsaved changes, Esc. Create mode (button on setup step 4) can set height / weight; edit mode (Profile → CUSTOMIZE PLAYER, `data-act="custom"`) locks height / weight because they feed physics (mass / radius). Never touches ratings.
- **Handedness**: `p.lefty` (from `C.player.look.hand`) is a presentation flag on the user's engine player; `A3` mirrors ball-arm poses (`bh`, `Vb`) and the ball attaches to `handL`.
- **Audio — js/audio.js**: buses crowd / sfx / pa (+ commentary volume on speech); `AUDIO.mix`, `AUDIO.mute` persisted in `rtg_audio` beside the old `{on, vol}`; settings section `AUDIO.settingsHTML()` (live sliders via a global `input` listener, per-channel mute, ▶ preview) in both settings screens; `AUDIO.react(v, home|away|homeSad|awaySad)` with anti-stacking, `awayCheer`, decaying `boost()` fed into `pulseMix`; pitch variation (`det`). iOS touchend unlock added.
- **js/booth.js — `BOOTH`**: ~150 original lines by category, name variation (full / last / first / number / "the senior receiver"), stat colour only from real `M.stats`, `C.stats.season` and last season's history, light smack talk, recent-line memory (48), per-category cooldowns, priorities (3 cuts in, 2 / 1 never talk over), captions `#boothCap`. Hooks: `MATCH.crowdReact` (rewritten: intensity by late / close / rivalry / GameDay, home vs away crowd, go-ahead detection, turnover on downs), presnap build-up + situational calls, end of quarter / halftime whistle + call. Penalties still go to the PA (ref voice); a flagged play never gets a TD call.
- **Cinematic decision scenes** (`CUTSCENE.cine`): blurred, graded set + light sweep + grain + letterbox, the player's full 3D render in the foreground; SVG scene kept as fallback.
- Tests: tests/node/ui/v43.js (core `v43`), tests/browser/custom43.py (`custom-browser`). Not changed: physics, ratings, AI, rules, saves format beyond the optional fields above.
- Known limits: the model always wears a helmet, so hair styles other than twists / locs / flow only show on the Classic 2D field; towel / wristbands / high socks / eye black are 2D-field only (labelled in the editor).

## v42 (Dec 25, 2026): mobile / desktop feature-parity audit and fixes
- **Audit harness — tests/browser/audit42.py** (browser emulation, not physical devices). Opens ~107 screens (sign-in, title, settings, controls, saves, create, real player, practice, 1v1 + quick play menus, franchise entry + every college / NFL franchise tab + player card, every Road to Glory hub tab at HS / college / NFL, upgrade confirm, decision cards, pregame, postgame, week review) at phones portrait 320×568 375×667 390×844 393×852 430×932 (rotate card), phones landscape 568×320 667×375 844×390 852×393 932×430, tablets 768×1024 820×1180 1024×768 1180×820, desktop 1366×768 1440×900 1920×1080, and plays a career game at 8 of them (touch with CDP on phones / tablets, keys on desktop), auditing every control context, the pause menu, the HUD and the postgame. In-page checks: interactive element covered at its centre (elementFromPoint; scrollable-clear and inner-scrolled-out cases excluded), cut at the screen edge, horizontal page scroll, touch targets < 30 px, clipped button text, HUD elements overlapping / off screen. Only the top layer (open modal / pause / penalty card) is audited. `tools/parity_report.py audit.json` prints the parity table.
- **Fixes:** stamina moved from canvas to DOM (`RN.stamHud`) in a shared left HUD column `#hudL` with the objectives (desktop: stacked; touch: `display:contents`, stamina top-left, objectives top-right) — the objectives box used to cover the stamina bar on PC. Touch targets (`html.touchui`): `.rsub`, `.seg`, `.fr-tabs`, `.btn.xs`, `.ls-bar`, `.lk-edit`, in-game `.tc-row` buttons. `.p3d-note` hidden while a dialog / penalty card is open and moved to the top edge on landscape phones (it covered modal buttons). Passing cluster: throw-away (`#tc.pass .p7`) moved clear of receiver 2. Play banner resized / repositioned on short landscape screens (it wrapped off the bottom and over the HUD at 568×320); objectives chip moves top-left at ≤360 px tall; `#hudL` hidden under the play-call panel and pause menu; title buttons wrap on short phones. Report: tests/PARITY_v42.md. v41 `.neg` collision fix carried.
- No gameplay, save or progression code changed.

## v41 (Dec 25, 2026): career week — game-week hub, weekly agenda planner, decision cards, week in review
- **Presentation over existing systems; no simulation change.** Hours / effects still come from `C.plan` + `RTGUI.FX` (processWeek unchanged). One fix: `CAREER.hubClick` plan cap now uses `RTGUI.L(C).planMax` (was a hard-coded 20/24; NFL has its own handler, so nothing changes in play).
- **js/agenda.js (new, after rtgui.js) — `WEEK`.** `sync(C)` keeps a week ledger `C.wk {key, gi, start snapshot, locked, drill, lifted, plan}`; when `key` (level|year|gi) changes it closes the old week into `C.weekRecap` (+ `C.weekRecapSeen`). `logDecision` (called by CUTSCENE) keeps `C.decLog` (last 40, keyed to the week). All three fields are optional and created on first use — old saves load untouched (tested).
- **Screens:** `WEEK.bar` (frame, every career screen: week, opponent, day, progress, NEXT step), `WEEK.hub` (home hero: checklist + the existing matchup card), `WEEK.agenda` (replaces RTGUI.agenda; the v35 body stays as fallback): header + 4-step stepper + hours left, 7-day calendar (`layout`: largest-remainder split of each activity's hours over the prep days by `ACT[k].days` weights; game day HS Fri / college Sat / NFL Sun (TNF Thu, MNF Mon; NFL weeks start the day after the game)), activity list with steppers + REQ/OPT, detail panel (`effects`: per-hour marginal deltas from FX, film/GPA requirements from the real penalty/eligibility thresholds), meters (`meters`: energy / GPA / trust / chemistry / brand / SP with tiers), this-week items (`items`: plan lock, story queue, BATTLE, drill, weight room), lock bar. `recapCard` (home + agenda): games, scheduled vs completed, decisions, before/after snapshot deltas, up next, START WEEK button.
- **Clicks:** `data-wsel`, `data-wlock`, `data-wrecap`, `data-act="decide"` (runs `CAREER.showStory`) routed by `WEEK.click` from `CAREER.hubClick` (college/NFL fall through to it).
- **Decisions (cutscene.js):** choice cards (stated tradeoff in parentheses split out as a hint), select → CONFIRM (tap the selected card again or Enter also confirms; 1–4 / arrows select), outcome panel when the choice returns a result line. Single-choice scenes still resolve on one tap.
- **css/week.css (new).** Breakpoints 1180 / 900 (stacked, inline detail, compact calendar chips) / 760; landscape phones use the left rail from mobile.css. Fixed a v35 bug: `.neg` (negotiation modal) also matched `.rd.neg` deltas and made them 640 px wide (trust history overflowed) → `.neg:not(.rd)`.
- **Tests:** tests/node/ui/week41.js (71 checks: calendar conserves hours, game day, FX-exact effects, clicks, review numbers, decisions, old saves, full HS season), tests/browser/week41.py (desktop 1366/1920, tablet 768×1024, phones 844×390 / 667×375: full week flow, decision confirm, review, reload persistence, overflow + overlapping-button checks). ui35 HANDLED keys updated.

## v40 (Dec 24, 2026): stadium / field / lighting visual overhaul (visual only)
- **No gameplay change.** Engine, physics, AI, ratings, career, saves, 1v1 sync (MPLINK.SIM unchanged), controls and touch are untouched. Kicks still use PHY.BAR / POST_HALF; only the drawing changed. Guard: tests/node/visual/stadium40.js fails if any non-renderer file reads the style system.
- **js/stadium.js (new, loaded after render.js)** extends RN via Object.assign. `RN.stadiumStyle(M)` → key `bowl | multitier | open | modern | partial | dome | retract | canopy | hs | facility` from venue data (`ROOFS` table of public roof facts by team abbr; `V.roof` / `weather.indoor` → roof; a retractable roof is drawn closed only when the game is indoor). Cached by `RN._sty(M)`.
- **Crowds:** procedural crowd texture (12 yd × 12 rows, calm + cheering frame, 4 mips, team palette, empty seats from `V.fill`) mapped onto deck planes by `RN.texSurf` — one affine **pattern fill per constant-depth strip** (strips subdivide where depth changes fast; mip chosen per strip). Replaces one fillRect per fan; faster than v39.
- **Architecture:** `stands()` rewritten (same deck dimensions as v39 via `_geo`, so framing is unchanged): end + sideline lower decks, upper decks / end upper deck, `deckDetail` (stairs, cross-aisle, tunnels, rail — all poly3 quads), `ribbon` LED fascias, `suites`, `canopyEdge` (partial / modern), `bleachers` (HS), `board` (bigger, lit), `lights40` (towers + bloom sprites at night). `venueExtras` now only draws the HS press box + poles.
- **Roofs:** `sky40` (no outdoor sky when `closed`), `roof40`: arched trusses, purlins, retractable centre panels + track girders, ETFE grid for canopies, catwalk light banks with additive glow. `line3` honours `RN._wcap` (caps steel passing over the lens).
- **Field:** `grass40` (blade/blotch texture, 5 mips, skipped on Low), number arrows, numbers fade out to 95 yd, `posts40` gooseneck posts drawn after the stands (fixes posts hidden behind end decks). Softer 2-layer contact shadows.
- **Atmosphere:** `atmos` haze band toward the horizon (by roof / night / weather), `vignette` (Medium+). P3D `light()` adds matching `THREE.Fog` and treats roofed stadiums with dome lighting. Precipitation is not drawn under a closed roof (weather effects on play are unchanged).
- **Quality:** `RN.vq()` 0/1/2 from the graphics setting + governor (Low/2D: no grass texture/vignette, fewer strips and trusses).
- **Measured** (headless Chromium, SwiftShader software GL, 2 CPU cores; median RN.draw ms incl. 3D, Balanced): desktop 1280×720 open night 12.9 → 10.8, dome 8.6 → 7.7, NFL open 7.7 → 8.2, HS 6.2 → 7.7; phone 844×390 @2x: 11.5 → 6.8, 9.0 → 6.3, 7.6 → 9.8, 5.7 → 11.2. Not measured on physical devices.
- **Tests:** tests/browser/scenes40.py (12 desktop + 5 phone scenes from fixed cameras; fails if the outdoor sky is drawn under a roof or on page errors; screenshots to tests/.out), tests/node/visual/stadium40.js (style resolution + visual-only guard).

## v39 (Dec 24, 2026): touch tutorial on first launch per device
- `TOUCH.tut()` stores `rtg_touch_tut` per device ('done' / 'skip'). `TOUCH.offerTut` on the title (first launch on a touchscreen, any account) → Practice picker → TUTORIAL. `TOUCH.gameTut` on the first KICK OFF if put off → tutorial as the career's own player, then back to the pre-game.
- Tutorial: touch wording for every step (`touchText`), touch-only steps for QBs (`touchSteps`: tap-the-field snap, throw by touching a badge), new OL steps, `solo` tackle steps (`setup.soloTackle`: other defenders hold the carrier up, only the user tackles), catching steps force the throw to the user, WR pitch step also counts being the trailer (`S.latTo`). Fixed: the audible step re-audibled every frame and never completed (no IN.flush).
- Touch: quick taps hold their keys ~70 ms (held-key actions register), hot-route mode resets each play, tutorial card above the touch layer.
- Test: tests/browser/mtut38.py — every position's tutorial completed with touches only (CDP touch events), plus the first-launch / first-kickoff offers.

## v38 (Dec 24, 2026): mobile (phones landscape-only, tablets both ways), touch controls, Google sign-in, PWA
- **Touch controls — js/touch.js (TOUCH).** Drives the same key codes as keyboard / pad through `IN.tPress/tRelease` (input.js: per-source sets, so a key is released only when its last finger lifts; `IN.held()` = keyboard ∪ pad ∪ touch, which 1v1 guests now send — fixes pad input for guests too). `LIVE` (engine.js) records the play the human is stepping; `TOUCH.ctx()` reads it each frame and renders only the buttons for the moment (pre-snap QB / defender, pass, ball carrier, receiver, ball in air, blocker, defense, kick meter stage, fair catch). Floating stick = 8 sectors (like WASD), rim = sprint (setting). Receiver badges on the field are touch targets (`hitRecv` via `RN.proj`). Field tap = SNAP / kick meter. Every finger is tracked by pointer id with capture; up / cancel / lostpointercapture / blur / pagehide / orientationchange / context change release its keys. Settings: on/off/auto, pass hold vs tap, stick sprint, size, left/right layout, vibration, full screen.
- **Phones are landscape-only.** `TOUCH.phone()` = touchscreen with short side < 500 px. Upright → `#rotGate` covers the app and a live play pauses (Escape key event). First tap: fullscreen + `screen.orientation.lock('landscape')` where allowed (Android Chrome; iOS Safari can't lock — the gate does the job). Manifest orientation landscape.
- **Layout — css/mobile.css** (loaded last). Safe areas (`viewport-fit=cover`, env()), dvh, 16 px inputs, `touch-action`. `html.touchui`: overlay, scorebug scaled to fit beside ❚❚ / 🎥 (`TOUCH.fitBug`), objectives tucked away, meters at the top (render.js `TC`), canvas HUD offset by safe areas (`RN.safe`). Landscape phones (`orientation:landscape and max-height:500px`): hub sections on a left rail, one-row header, horizontal score bands, postgame tabs + thin sticky CONTINUE bar, sticky dialog actions. Narrow widths: bottom section bar, postgame tabs (`.bp-tabs`, `RTGUI.post` + `nextLine`). Camera lens `RN.fH()` keeps portrait (tablets) from becoming a slice.
- **Keyboard-only paths migrated:** drills (`ARCADE.pad`: buttons send the drill's key events), tutorial text (`TUTORIAL.touchText`) + Skip / Leave buttons, practice hints (`thint`), flashes, cutscene / pause / kick-menu wording, ❚❚ / 🎥 dispatch real Escape / O key events so every mode (practice listens on document) reacts.
- **Graphics:** models pref adds `balanced` (DPR 1.5, 8 detailed men, 1024 shadows). Auto on phones caps at 1.5x (`P3D.mobile()`, `RN.dprMax()`); Low = 1x, no detailed men, no shadows; High = 2x.
- **Google sign-in (auth.js):** `ACCOUNT.google()` popup → redirect fallback (`getRedirectResult` on init); `firstProfile`; `linkGoogle()` from Settings → Account; friendly messages for account-exists / credential-in-use / unauthorized-domain / operation-not-allowed. **Needs the Google provider enabled in the Firebase console** (Authentication → Sign-in method) and the site's domain listed under Authorized domains.
- **PWA:** manifest.webmanifest, sw.js (network-first code, cache-first model files per version, never caches Firebase / saves), icons/ (192, 512, maskable, apple-touch). package.py ships them in the flat build. SW registers on https only.
- **Title:** Quick Play (1v1 lobby with Play vs CPU first), Practice (tutorial at any position with a throwaway player, nothing saved), Settings (works without a career), Controls (touch first on touchscreens).
- **Throwing in the grasp (engine.js `graspOK / graspStart / graspStep / graspThrow`):** a passer caught behind the line (not a full-speed hit stick) is held ~0.3–0.5 s (stronger QBs longer, a second rusher ends it). He can throw — user by releasing a receiver, CPU by its read (30–65% go for it, by awareness). The throw risks a fumble before the arm comes forward (7–23%, worse late in the window, weak QB, two rushers), adds 4–13° error, cuts velocity; no throw = sack (small strip-sack chance). `S.ev.graspThrow`. MPLINK.SIM = 'v38'. Test: tests/node/gameflow/grasp38.js.
- **Tests:** `tests/browser/mobile38.py` (10 sizes; touch-only QB / CB / K play via CDP touch events incl. two fingers; touchcancel; rotation; pause; a whole game to the postgame; drill pad; PWA files; graphics presets; Google sign-in stub; 1v1 touch input; phone ↔ desktop same account). `tests/browser/mperf38.py` (manual phone-performance probe, CPU 4x throttle). fbstub gains Google sign-in.
- **Limits:** emulation only (no physical device); iOS Safari ignores orientation lock and element fullscreen on iPhone; Google sign-in inside an iOS home-screen app may open Safari; real 1v1 between two phones not run.

## v37 (Dec 22, 2026): broadcast postgame + shared presentation components
- **Components (js/rtgui.js, "v37 BROADCAST COMPONENTS"):** `teamOf` (logo, name, records the game actually tracks, AP rank), `band` (scoreboard band, used by postgame, pre-game modal, dashboard next game), `tiles` (per-position stat tiles + grade), `compare` (team stat bars; falls back to a contrasting colour when both teams' colours are close), `timeline` (scoring log with running score, short labels), `wire` (news since kickoff, NIL/scholarship/injury tags), `progress`/`prow` (grouped week-over-week deltas with click-to-explain), `upNext`, `post(o)` (the postgame page; CONTINUE focused, Enter continues via `enterKey`), `weekSummary` (bye week, same look).
- **Data integrity:** everything shown comes from the match box, `M.scoring`, the before/after `snap(C, true)` and `C.news`; nothing is invented. New box field `fd` (first downs: a non-turnover, non-penalty play that gains the line to gain or scores). Level modules pass structured extras (HS tape/stars/position rank; college AP rank, record, injury; NFL record, injury, cash).
- **CSS (css/rtg.css):** `.bpost` grid (6 cards; 12-col desktop, re-spanned ≤1180px, single column ≤820px). Stat tiles use `.bst` (not `.bt`, which is the battle card). Numerals scale with `clamp()` so tiles never clip at 1024px.
- **Tests:** `tests/node/ui/postgame.js` (37 checks: win / close win / loss, good and bad QB, multiple scores, failed and good 2-pt, safety, missed PAT, with and without recruiting news, several positions, tooltips, no invented values) and `tests/browser/post37.py` (real simulated games at HS / college / NFL and a defender, 4 window sizes: no sideways scroll, no clipped numbers, no overlapping cards, band and timeline match the score, CONTINUE focused, Enter continues, rows explain themselves, no page errors). bounds32 now counts deliberate step-outs (decided only with a tackler inside 2.6 yd) separately from open exits; it had been failing about half the time since v32.

## v36 (Dec 22, 2026): save-system integrity overhaul; coach makes the career try call
- **Root cause of overwritten saves** (a slot number was the only identity; nothing checked whose save a slot held): (1) New Career / Play as a real player defaulted to slot 1 and only refused franchise slots → `SAVE.write(slot)` replaced the career there; (2) new franchises defaulted to F1 and the "used" marker (`FRUI._used`) was never filled → replaced franchise 1; (3) `CAREER.load()` set `C.slot='1'` when missing (imported files / old saves) and imported files kept a slot number that might belong to another career; (4) Settings "Save slot 1–5" buttons wrote over any slot; (5) `importLegacy` copied a device AUTOSAVE into `auto` but stamped `slot='1'`; (6) fallbacks `c.slot||'1'`, `slot||this.slot||'F1'`; (7) the franchise autosave timer survived quitting and could write a newly started universe into the old slot; plus clock-based (`_savedAt`) cache/cloud choice and no backups.
- **Identity:** `C.saveId` / `FR.U.saveId` (random, permanent), `_rev` (monotonic). Pre-v36 saves get a deterministic id from slot + player (`SAVE.legacyId`; franchises `FRSAVE.fid`) — idempotent, unique per slot, written on the next successful save. `SAVE.bind(C, slot, uid, base)` ties the live object to its slot/account and the account revision it was based on; writes from an unbound or mismatched object are refused (status "blocked"), never redirected.
- **Storage (Firestore users/{uid}/saves):** header `{slot}` = { id, rev, cur, layout:'ab', kind, meta, savedAt, v } + data docs `{slot}~a` / `{slot}~b`. A write fills the idle side, then a transaction re-reads the header and flips `cur` only if identity and revision are unchanged (`cloudWrite`). The idle side is the previous version (backup). Pre-v36 inline headers are read as-is; the first write keeps their data as `~b`. If security rules reject the `~` docs (permission-denied) it falls back to a transactional single-document layout. Deleted saves → `del~{id}` (+ `del~index`, newest 3). Browser cache: `rtg_acct_{uid}_{slot}` (+ `~prev`, + `_synced` = last account revision it matched). Franchises (Realtime DB): `fr/{uid}/_idx/{slot}` {meta,at,id,rev,cur} + blobs `fr/{uid}/{slot}` and `{slot}~b`, index flipped with an RTDB transaction; legacy career-slot franchise stubs kept and identity-checked.
- **Ordering:** one queue per save id (`SAVE.save` / `autosave` per-id debounce; newest state wins; `flush` also writes the active career). A write is accepted only if the account still holds the exact revision this copy was based on → an older window / another computer's progress is never overwritten; the rejected copy is kept as "progress set aside" (orphan) in Saves. Account switch: binding uid checked on every write; `SAVE.closeAccount()` / `FRSAVE.closeAccount()` on sign-out.
- **Local vs cloud:** account is authoritative. Read: account copy unless this browser is ahead of an *unchanged* account copy (offline play → loads browser copy, syncs on next save); if both moved on, the account copy loads and the browser's is set aside; a browser copy of a different save is set aside, never loaded or dropped. Status: Saving… / Saved (account confirmed) / Saved on this device · sync pending / failed (retry) / blocked. `#saveInd` bottom-right.
- **New saves:** `SAVE.allocate()` returns a slot only if both account and browser show it empty and the account was reachable (offline → paused). `SAVE.createIn` writes with expectEmpty + requireCloud. Full → `SAVEUI.full` ("All save slots are occupied.": review / delete… / cancel / return to menu). Delete: `SAVEUI.confirmDelete` (checkbox + button; identity re-verified, active save refused, backup first, emptiness verified after). Import: same career already in account → open it or import as a separate career (new id, own league DB via `fork`). Device saves copy only into empty slots.
- **Screens:** js/saveui.js (Saves page with slot cards from header metadata, details, recently deleted, set-aside progress, device saves; full-slot prompt; recovery screen for a damaged save with validated earlier versions). Franchise Load uses the same cards. Settings → "Save now" / "Manage saves" (slot buttons removed).
- **Career try decision:** `MATCH.coachTry` (head coach, both teams; chart + kicker accuracy + weather + underdog/late aggression); the player prompt (`askTry`) is gone; a "COACH: …" flash shows the call.
- **Tests:** `tests/node/saves/integrity.js` (77 checks, core) on `tests/lib/fakefire.js`; `tests/browser/saves36.py` (real screens, stub Firebase with transactions + fault injection); e2e34 updated for the coach's try call.
- **Limits:** real Firebase security rules not verifiable here (fallback layout covers rules that only allow the slot document); RTDB transaction on a slot emptied on another device can recreate it with the same save; deleted franchise backups are browser-only; no hands-on test against the live Firebase project.

## v35 (Dec 22, 2026): two-point conversion fix, Road to Glory interface overhaul
- **2-point bug — root cause.** The engine never knew a scrimmage play was a try: `endPlay` labelled any goal-line crossing `R.td` / 'TOUCHDOWN!' and credited passTD/rushTD/recTD + yards, and every consumer keyed off `R.td` (career banner + "Six!" call in `crowdReact`, celebration trigger, `REPLAY.worth/shots`, momentum +0.32, render glow, MP banner audio "Touchdown!", officials' goal-line evidence). Points were right only because `GAMEFLOW.tryPoints` re-read the flag. **Fix:** `convertTry(S, R)` (engine.js) runs at the end of `endPlay` when `S.setup.isTry`: `R.conv = {kind:'two', good, def2, by, pass}`, `R.td = R.defTD = false`, stats become `twoAtt / twoMade / defTwo / twoStop` (no TD, no yards), `R.box = null`, desc 'TWO-POINT CONVERSION GOOD' / 'TWO-POINT TRY FAILED' / 'DEFENSIVE 2-POINT RETURN'. Career already set `isTry`; **1v1 `mkSetup(..., two)` now sets it too** (MPLINK.SIM → 'v35': v34 clients are refused, they'd show the old banner).
- **SCOREEV (gameflow.js)** — one classification for every scoring outcome: `td, def_td, st_td, xp_good, xp_miss, two_good, two_fail, def_two, fg_good, fg_miss, safety` with points, labels, announcer lines, `celebrates(R)` (touchdowns only), `isTry`. Consumers use it: career banner (`.banner.conv.good/fail`) + announcer, MP `showResult`, celebration triggers (career + MP), `REPLAY.worth` (good/defensive conversions are worth one replay) and `shots` (one pylon look tagged with the event, not the TD package), `MOMENTUM.delta` (try = ±0.1/0.2), render glow, officials (`TD = R.td || R.conv.good` for goal-line reviews; `alt()` re-runs `endPlay`, which re-applies `convertTry`). `GAMEFLOW.tryPoints` reads `R.conv` first and still accepts pre-v35 results.
- **Career scoring log:** `MATCH.scoreEv(team, ev, pts)` → `M.scoring[]` for every TD / try / FG / safety (live, simulated, OT); used by the postgame scoring summary and the drive ticker. Franchise sims 2-point tries without the engine (no presentation bug there).
- **Tests:** `tests/node/gameflow/scoring.js` (core, 109 checks): real engine plays through the real career and 1v1 code at HS / college / NFL — regular TD, TD + 2 good, TD + 2 failed, XP good/missed, pick six, defence returns the try, safety, FG, repeated scoring (8+8+7), simulated try, MP conversion — each checking points, banner text/class, announcer, play-by-play, player stats, box score, replay classification, celebration, momentum.
- **Interface (js/rtgui.js + css/rtg.css).** `RTGUI` = design system (card, chip, bar, delta, tag, meter, sparkline, rows) + screens shared by all three stages, with a level adapter `L(C)` (team, depth, schedule → normalised games with importance tags from real schedule data, actions, plan rows). Hubs now render `RTGUI.frame` (identity header + grouped navigation: Home / My Player / Team / This Week / Season / Career with sub-tabs; every old tab kept). New/rebuilt screens: dashboard (`home`: next game + stakes + objectives preview, full-body 3D player — `P3D.portrait({full:true})` camera framing, condition/plan, coach trust, schedule), weekly agenda (`agenda`), profile (`profile`: identity, attributes grouped position/athleticism/mental with OVR weight, confirm modal showing cost + OVR before/after, abilities with requirements, development history, gear & perks, weight room), depth & trust (`depthTrust`), season (`season`), timeline (`career`), pre-game modal (`pregame`), postgame (`post`), bye summary (`weekSummary`), in-game objectives HUD + drive ticker (`hud` from `MATCH.renderBug`).
- **Exact previews:** the weekly plan formulas moved to `RTGUI.FX.hs/college/nfl`; each level's `processWeek` applies them (same math as v34), so the agenda's projections are what happens (tested). The old plan descriptions were wrong (HS said 0.6 SP/hr, real 0.38; college 0.45 vs 0.3; NFL 0.4 vs 0.28).
- **New save fields (all optional, old saves render; tested):** `C.track` (weekly OVR/trust/energy/SP/depth snapshots, ≤90), `C.trustLog` (trust changes with their reason, ≤30), `C.devLog` (upgrades / abilities, ≤40), `C.week.obj` (this week's objectives), `M.obj / M.objPaid / M.scoring`.
- **Objectives:** 3 per game from real stat lines by position (QB/HB/WR/DE/LB/CB/K; scaled by level, halved for backups). Live games only: +1 SP each, +2 coach trust for all three, paid once (`M.objPaid`). Simulated games show results without a reward.
- **Fixed on the way:** career meter / attribute bars had no visible fill (franchise `.meter div` and an undefined `--c1` overrode them); the hidden toast showed as a gold box at the bottom of tall pages; a reprised real player appeared twice on his own depth chart; portraits crashed when a screen drew the player before the header had seeded `P.ap` (camp, battle card).
- **Tests:** `tests/node/ui/career_ui.js` (core): all hub screens × 3 levels render with no undefined/NaN, agenda = processWeek, tracking/trust log, upgrade confirmation spends exactly, objectives pay once / not for sims, pre-game, 3 simulated weeks of postgames with scoring summaries, drive ticker, a pre-v35 save. `tests/browser/ui35.py` (browser): 132 screens (every section and sub-tab, 3 levels, 1280/900/390 px) with no dead buttons, no sideways scroll, no page errors, plus plan +/-, upgrade confirm and pre-game clicks.
- **Not done / limits:** no manual playtest on a real GPU (3D dashboard model verified only in software rendering); objectives are stat targets, not situational goals; drive ticker only shows drives of 3+ plays with a clear ending; franchise mode UI untouched; the college NIL / NFL money / shop / league screens keep their v34 layouts inside the new frame.

## v34 (Dec 22, 2026): permanent tests, shared game flow, live OT / 2-point tries, 1v1 reliability, catch process, gang tackles, CPU tendencies
- **Tests live in the repo now (`tests/`, see tests/README.md).** `python3 tests/run.py` (core, ~2 min), `--full`, `--browser`, `-k name`. `tests/lib/paths.js` finds the scripts in the source (js/) or flat layout, `load(files, {seed})` gives a seeded Math.random; `tests/lib/game.js` loads the WHOLE game into Node with an inert DOM (career / franchise / 1v1 code runs headless). `RTG_JS=<dir>` runs any test against another build (A/B). GitHub Pages excludes `tests/` via `_config.yml`; package.py copies tests/, _config.yml, .gitignore into the flat build. Fixtures: real saves + in-progress games (v32, v33) for save-compatibility tests.
- **GAMEFLOW (js/gameflow.js).** Rulesets (NFL / college / HS: try spots, OT format, OT timeouts, defence scoring on tries, dead ball on change of possession in HS), explicit flow states with a legal-transition table (`flow.bad` records any illegal move; tests require none), guards (`canSnap`, `beginReview/endReview`, `useTimeout` = one per team per dead ball, `applyOnce` result ids), try options / points / CPU 2-point chart, end of regulation → OT plans, OT possession bookkeeping, NFL sudden death / safety / clock-out ties (regular season) / postseason periods, college forced two (OT2) and 2-point shootout (OT3+), HS 10-yard-line OT, kneel-out math, invariants (`check`). Each mode keeps its own record with a small `flow` object inside it: career `M.flow`, 1v1 `G.flow`, franchise `G.flow` (sides 'us'/'them', 'A'/'B', 'H'/'A').
- **Career (match.js):** overtime is played live (otBegin / otHook / otFinal; college & HS OT untimed; NFL 10:00), every OT snap and 2-point try is a "moment"; the try is a decision (askTry prompt when the user's team scores, CPU chart otherwise), a 2-point try is a live play when the user's unit is on the field and otherwise runs headlessly through the engine (simTwo, ~60 ms); defensive scores end college / HS OT; victory-formation kneels from `kneelOut`; timeouts through `useTimeout`; 4th downs from CPUAI.fourthDown; tempo from CPUAI.tempo. Old saves: `GAMEFLOW.adopt` builds a flow for a resumed game.
- **1v1 (mp.js):** OT by GAMEFLOW for all three levels (was college-style only), forced two / shootout, `flowGuard` (host) handles the try and sudden death, CPU try from the shared chart.
- **Franchise (fr_sim.js / fr_play.js):** OT on GAMEFLOW (NFL 2025 rule replaced the old first-TD-wins rule), try options / chart, shootout; franchise live games now have hidden momentum and CPU tendency adaptation. (Review / challenges in franchise live play: still not wired.)
- **MPLINK (js/mplink.js) + mp.js:** version handshake (PROTO 4 + SIM 'v34'; mismatched or old clients are refused with a reload message — bump `MPLINK.SIM` whenever engine / rules change), heartbeat with states ok / lag / interrupted (≥4 s, host freezes the play) / lost (≥45 s), full snapshot resync (game record + live play setup + frame) after an outage or when a guest rejoins with the same code, host-stamped message sequence (duplicates / stale ignored), guest decision ids (applied once), a closed WebRTC channel falls back to the relay instead of ending the game. No host migration: if the host is gone the guest is told and the game ends unrecorded.
- **Catch process (engine.js procStart / procStep / procContact / procGround):** a catch (and an INT) is complete after ~0.4–0.5 s of control; a hit before that can knock it out (incomplete, never a fumble), going to the ground can too (diving catches most). Odds from CTH / CIT / SPC / STR vs the hitter's HPW and arrival speed; every roll stores a margin. OFFICIALS has a new evidence kind `control` (reviewable, overturnable; reason text, CATCH POINT replay focus).
- **Gang tackles (engine.js wrapStart / wrapJoin / wrapStep / wrapEnd):** arm / ankle / drag / gang tackles on a carrier with momentum become a pile: tacklers join (each takes his own spot around the man and slides there), force balance with pw() (mass × strength) and TAK / BTK, approach angle, offensive helpers pushing; outcomes: stopped, slowed, driven back, dragged down, one-on-one break free; forward progress is the spot; one strip try per pile. Big hits / dives still stop him at once. Animation reuses the pile tags (tushT / pushT) that 1v1 already syncs.
- **CPUAI (js/cpuai.js):** situational 4th downs (field position, distance, score, clock, kicker range, OT format), defensive timeouts, tempo; `TEND` tendency tracker (run/pass by down-distance bucket, run side, formation, favourite target, deep shots; decays ~6%/play; confidence shrinks toward neutral by sample size and difficulty), `defense()` turns a read into a call bias + adjustments (`adj.lb/safety`, new `adj.slide` box shade, `setup.bracket` safety roll + catch-point help on the keyed receiver), `offBias()` lets a CPU offence exploit a user's blitz / man / zone habits. Wired in career (vs the user's team), 1v1 CPU, franchise live play. Learns only from plays already run.
- **Performance:** shadow proxies (full-detail men cast shadows from the decimated mesh on layer 1 — shadow-pass triangles −62%), developer overlay `js/perfhud.js` (`?perf=1` or the backquote key: fps, frame-time spread, JS time per system, detailed players, triangles, GPU string, shadow-pass A/B, 30 s report copied to the clipboard). P3D.stats gains near / renderMs / shadows / q.
- **Controller (input.js):** Gamepad API mapped onto the existing key codes (see README); keyboard keeps working.
- **Not done / limits:** pass placement, option routes, new career positions (TE/S/DT), broadcast overlays — deferred (core systems first). No manual playtest; no real-GPU numbers; franchise live play has no review / challenges; fumble reviews still always stand (no down-by-contact timing); NFL OT ties happen more often than in the real league (~15–30% of simulated OTs end tied vs ~7%) because simulated drives score less than real ones.

## v33 (Dec 21, 2026): cameras, replays, review & challenges, hidden momentum, animation and presentation
- **Camera (render.js, replay.js `CAMERAS`/`CAM_ORDER`/`CAMUI`, player3d.js `camera`):** the projection has a yaw (`cam.fx/fy/rx/ry`, `RN.dep`, `RN.setAngle`); yaw 0 is exactly the old behind-the-play camera. All world quads that can cross the near plane go through `RN.poly3` (true near-plane clipping) instead of `clipX`. `follow()` = focus logic (unchanged rules + RB/TE/QB position framing, velocity lead, ball/defender-in-frame widening) → placement by mode → springs on position, height, heading, focal length and lens shift (`hz`), softened briefly after big target jumps. Modes: Standard, Wide, All-22, Zoom (behind the play), Broadcast (far sideline, panning, offense left→right), End Zone (downfield looking back), Defensive Perspective (v30 position cams; DE/DT now frame the QB too). Prefs `camO` / `camD` (old `camera` pref still read). Settings tab, pause → Camera, and the **O** key in career, franchise live play and 1v1. Stands/decks on the camera's own sideline are skipped in yawed views.
- **Replay (replay.js `REPLAY`):** ring buffer of reused Float32Arrays (30/s, 16 s, two pools so the last play survives while the next records), event markers (snap/throw/catch/int/fumble/oobCatch/whistle), a director (`shots`) that picks angles and slow motion by play type (TD → broadcast + pylon, INT → tight + wide, sideline catch → sideline cam, sack → pocket cam …), a bar with timeline scrub, ¼×/½×/1×, angle cycle and done; `save/restore` puts the live state back exactly. Replays never touch score/clock/possession.
- **Officials (js/officials.js, new):** evidence recorded by the engine (`bmargin`, `S.secure.m1/mMin`, `S.oobInc.m`, `S.fumEv`; goal-line margin from the carrier). The on-field official judges it from his position (error grows with distance and bodies in the sightline; its direction comes from his viewing angle — deterministic, no dice); only plays settled at that spot can be ruled differently (`alt()` re-runs `endPlay` on a copy for the other ruling). Review verdict from the margin with 0.03 yd resolution: overturned / confirmed / stands (inconclusive). NFL and college (2026): 2 challenges, a 3rd after a win, timeout required and lost on failure; booth reviews scores, turnovers, inside 2:00 and OT. HS: no replay (and no officiating error). CPU challenges when it believes the call is wrong and the stakes beat the cost. Career: `MATCH.reviewFlow` (from `playDone`), counts in `M.chal`. 1v1: host-only `MP.reviewMP`; guest gets `chq` (prompt) / `review` (presentation with the host's verdict). Franchise live play: no officiating errors or challenges (not wired).
- **Momentum (js/momentum.js, new):** one signed value per game (`M.gmom` career, `G.gmom` host in 1v1), event deltas, ×1.25 in close 4th quarters, 0.9 decay per play, saturating, never reads the score. Applied only in `addP` as ≤ ±2 rating points on AWR/PRC/accuracy/hands/ball security/tackling (never speed). Home crowd hype follows it in career. Tests: bench/mom33.js (±1 extreme = ±2% yards/play vs +35% for +6 team ratings).
- **Animation (anim3d.js):** per-player style copies shaded by SPD/ACC/AGI/STR/weight, an EDGE style for DEs, a planted-cut dip/lean on hard direction changes (agility-scaled), QB weight transfer (rock back in the wind-up, drive through the release) and an eased follow-through.
- **Movement (engine.js `steer`):** acceleration falls off near top speed (quick first steps, gentler top end; same average). A heavier-men-turn-slower term was tried and removed (-18% yards/carry).
- **Presentation:** adaptive lighting (`P3D.light`: day / night stadium banks / overcast-rain-snow-fog / dome), shadow map 2048 → 1024 on the slower governor step, big-hit lens nudge + turf puff, a soft team-colour edge glow on scores/turnovers, compact broadcast scorebug with per-team timeout bars, challenge prompt and review cards (style.css v33 block).
- **Tests (bench/):** camlab33.py (deterministic camera metrics + shots), rp33.py (replay restore, memory), off33.js (officiating frequency), chal33.js (23 rule checks), e2e33.py (career challenge overturn + failed challenge), mpchal33.py (1v1 guest/host challenge sync), mom33.js, stats32b.js (seeded A/B).

## v32 (Dec 18, 2026): field boundaries, out-of-bounds and catch validation
- **Root causes:** catchCheck() never looked at the receiver's position, so a man standing past the sideline or end line got a completion (and a catch past 110 was spotted as a TD); AI movement had no boundary awareness at all (route waypoints were clamped inside, but momentum, flats, coverage and pursuit carried men out — ~19% of plays had someone run off the field); the QB's lead point sat 0.5 yd inside the line, a spot only an out-of-bounds catch could reach. Field geometry itself was consistent (render and engine both use PHY.HALFW / -10..110).
- **Catch rules (engine.js):** `footOut(p)` (feet on/over a line = out). A ball touching an out-of-bounds player is dead → incomplete (`S.oobInc`, result text says why). `S.secure` after possession: NFL needs the second foot down in bounds (0.18 s), HS/college one foot — same for interceptions. Carrier OOB test uses the same line rule; an offensive carrier out the back of his own end zone is a safety.
- **Boundary awareness (`boundAware`, AI only, scrimmage):** anticipates sideline/end line from distance, velocity and braking; removes the outward share of the heading (speed kept for men angling along the line, a man heading straight at it settles); counters outward momentum; walks shoved-out men back in. Contact (collide) is untouched, user-controlled men are never steered. Carriers: step out when pinned with a tackler arriving (decided once per run), and run for the sideline when `setup.clockOut` (Q2 ≤ 2:00, Q4 ≤ 3:00 and not leading — match.js setupFor, mp.js mkSetup).
- **QB aim:** catch point kept ≥ 1.1 yd inside the sideline and short of EZ_BACK.
- **Tests:** /home/claude/bench scen32.js (18 scenarios), bounds32.js (audit), stats32b.js (seeded A/B), mpsync32.py.

## v31 (Dec 17, 2026): optimization / bug pass (no new features)
- **Loading (flat GitHub build):** `tools/package.py` writes `window.RTG_BUILD` into index.html (model part counts + gzip parts). `PM.load` uses it to skip the 3 probing 404s, fetches parts in parallel, and inflates `player.glb.gz.N` / `player_lod1.glb.gz.0` with DecompressionStream (falls back to the raw parts). `assets_check.py` verifies the gz parts inflate to the manifest files. Folder build unchanged.
- **Rendering:** `R.debug.checkShaderErrors` off unless `?debug` (synchronous getProgramInfoLog stalls). Near-detail meshes only when the man projects ≥ `P3D.LOD_PX` (110 device px) tall (`pxTall`), so small windows stop drawing 55k-tri players that cover ~100 px; no change at 1080p+. 3D layer styles written only when they change. Portrait cache capped at 400.
- **Multiplayer:** play time rides in the binary frame (f[P*10+8]); meta is sent only on change / with messages or sounds / 1 s keepalive (`MP.sendMeta`). Guest extrapolates players, ball (velocity from the last two frames) and play time between frames in every transport (was relay-only), capped at 0.12 s.
- **Bugs:** RB handoff on a late mesh (draw, >1.4 s) transferred the ball across up to 7 yd — now the back closes to the QB first (engine.js aiOffense); aiQB fallback the same. Drill key listeners (`t_hold`, `t_balance`) now removed when a drill is interrupted (`T.dispose`); awards overlay removes its resize listener.
- **Benchmarks:** /home/claude/bench (bench31, gpu31, load31, leak31, mpbw31, fuzz31.js, vis31).

## v30 (Dec 17, 2026): 1v1 overhaul — position cameras, onside kicks, victory, tush push, trick plays
- **1v1 only:** the new plays live in `MP_PLAYS` (playbook.js), not `PLAYS`; `mpPlayById()` is the 1v1 lookup. Career, franchise, practice and CPU play callers elsewhere never see them.
- **Defensive cameras (render.js `defCam`/`defPos`):** CB = you + your receiver (man target, else nearest route runner); S = receivers entering your half, weighted deep; LB = backs/TEs/blockers in front of you; DE = the tackle on you with the QB in the background; DT = the lineman on you. In the air every position leans toward the ball (tag `<pos>+ball`) but stays behind you; pursuit once someone carries it. Applies pre-snap too. `RN._camLook` exposes the look point for tests. A DB in coverage is no longer auto-switched to the nearest man on a handoff/trick pass (`mpHandoff` dbHold).
- **Onside (engine `onsideAlign/onsideLaunch/onsideTouch/onsideOK`, special.js `onsideAI`):** kickoff menu offers ONSIDE LEFT / POP / RIGHT; the kicker uses the normal meter; the ball is a live loose ball (driven into the turf for the big first hop, or a pop-up); the kicking team can only take possession after 10 yards or a receiver's touch (muffs are tracked); results via `R.onside`/`kickTeamBall`. Headless: side kicks recovered by the kicking team ~7%, pop ~1%, no illegal early recoveries.
- **Victory (`kneel`):** VICTORY formation, snap, QB kneels (`kneelStep`, fall pose 'knee'). Offered on the SITUATION tab only when `MP.kneelOK` (ahead, Q2/Q4, ≤2:30). CPU kneels when up late.
- **Tush Push (`tush`):** TUSH formation; `tushStep` moves the pile as one (line + pushers on the QB + QB drive vs everyone in the box, mass x STR x RBK/BSH); forward progress = furthest point; tackles are suspended inside the pile; can break through. Hold forward to drive (+8%). Headless avg ~1-2 yds, not automatic.
- **Trick scripts (`seq`, `trickStep`, `aiTrick`, `setPath`):** steps give / pitch / lat / fake / wait (pump, statue) / pass / catchLat / run. Gives meet at a predicted point; pitches are real laterals that must be caught (OL rarely catch them); passes by any holder (keys 1-n map to the play's targets). Paths support timed waypoints [dx,dy,t]. Disciplined DBs stay in coverage on trick passes; CB/S keep contain on trick runs.
- **UI:** SHORT YDG, TRICK and SITUATION tabs render large cards (diagram with ball path, formation, risk + exchange count, description, assignments) via `MP.specialCards`; standard tabs untouched. Trick plays lock after one use per half.
- **MP sync:** meta carries the script step, passer, onside flags and the new animation tags (pump, statue, fake, push, tush, gave).
- Tests: tests/sim30.js, onside30.js, v30mp.py (every play in a real 1vCPU game), v30cam.py (position cameras), v30sync.py (2-player onside + Philly Special + independent cameras), v30vis*.py (3D shots).

## v29 (Dec 16, 2026): identity, ball, contact physics, penalties you can see, coin toss
- **Names:** `PM.jerseyTex` prints the nameplate at every level (the HS exclusion was the bug); `uni.noName` (from `BRANDING`, `B.noName`) turns it off for teams that wear no names. Names come from the roster system (verified with tests/names.py and tests/identity.py).
- **Skin:** near and far LODs share `skinTint`, roughness 0.56, no clearcoat, so tone no longer shifts with distance.
- **Football:** `P3D.ball` builds a LatheGeometry prolate spheroid with a canvas texture (`footballTex`): pebbled leather, 4 seams, lace + 8 cross-stitches, stripes for college/HS. Hand-change blend (0.16 s) so handoffs/catches never teleport; tumble for laterals/loose balls; juggle while bobbled.
- **Toss / exchanges (engine.js):** the toss is `lateral(S, qb, rb, { toss: true })` — ball state `lat`, `S.carrier` null in flight, possession only on `latCheck` catch; a missed toss bounces off the back and lands `loose` (fumble). `exchangeFails()` gives handoffs a small CAR/weather/backfield-pressure fumble chance.
- **Contact (tackles):** `pw()` = mass x strength; moves apply only to the first defender; stiff arm scales with size ratio and loses 40% per repeat; truck uses sqrt(size) x momentum; spin/juke vs defender AGI; `c.load` (broken tackles this play) makes each next one harder; user-QB bonus cut to 0.04-0.05. Tackle kinds (`S.tk.kind`/`d.tkKind`): shoulder, hit, wrap, drag, open, low, gang, dive. Bobble (`c.bob`), peanut punch (`d.move === 'strip'`, AI uses it as the second man in), fumble scramble with dives.
- **Pass interference:** `coverContact()` from the collision solver records real contact (who initiated, playing the ball or not, before arrival); `piCall()` flags DPI/OPI from it; pre-throw contact beyond 5 yds feeds illegal contact / holding in `liveFouls`. Headless: ~1% DPI per pass attempt.
- **Penalty presentation:** `throwFlag()` (engine) + `RN.refFlags()` (render): the official who saw it throws a yellow flag from where he stands; the offender acts out the foul (`p.foulAct`: lurch, jump, grab, arm, push, shove); the referee signals after the whistle (`RN.SIG`). 3D flag in `P3D.flags`, 2D in `RN.drawFlags`. Dead ball held until the flag lands.
- **Camera:** defensive cam tracks the ball in the air for every defender (`tag 'track'`); `ballCall` adds PASS BREAKUP OPPORTUNITY.
- **MP:** coin toss phase (`G.phase === 'coin'`, `MP.coinResolve`, `COINFX` overlay on both screens, CPU calls/chooses in 1vCPU); animation tags, flags and laterals synced in meta; lateral flights get their own frame code. Kick-return log now names the receiving team.
- Tests: tests/sim29.js (headless tosses/runs/passes), tests/phys29.js (contact), tests/v29vis.py (3D toss, false start flag, coin), mpmix.py / cpu.py updated for the coin toss.

## v20 (Dec 14, 2026): Blender-built player models
Full report, diagnosis, reference log: `data_src/V20_PLAYER_MODEL_BLENDER.md`.
- **Players come from one Blender template.** Every player is the MakeHuman CC0 base mesh plus equipment, built and rigged in Blender (bpy 4.5 LTS) by `tools/blender/*.py`.
  - Exported to `js/assets/player.glb`, `player_lod1.glb`, `player.json` and `eye.png`.
  - Rebuild with `/opt/bl/bin/python tools/blender/export.py`. Install Blender's Python module with `python3.11 -m venv /opt/bl && /opt/bl/bin/pip install bpy==4.5.*`.
  - The MakeHuman data comes from `git clone https://github.com/makehumancommunity/makehuman` (path in `tools/blender/mh.py`).
- **Runtime:** `js/playermodel.js` (PM) instances the template per player (skeleton, morphs, colours, uniform textures). `js/vendor/GLTFLoader.js` loads it.
  - `player3d.js` keeps the pose system and the governor.
  - `js/char3d.js` and `js/meshworker.js` (the v19 SDF models) are removed.
- **Jersey texture layout:**
  - Torso u 0..1: front centre .25, back .75. v 0..0.68.
  - Trim band v .684..0.712.
  - Sleeves v .71..0.99 (left u .02..48, right .52..98).
  - Canvas textures use `flipY = false` (glTF UVs).
- **Template changes:** if you change the template in Blender, re-export. The game reads joints, joint offsets and morph names from `player.json`.
- **GitHub Pages:** `player.glb` is uploaded as `player.glb.0` / `.1` parts (the loader joins them).
- **Tests:** `tests/shots.py PORT PREFIX` (before/after camera set), `tests/live.py`, `tests/ol3d.py` (played match with 3D on).

## v19 (Dec 14, 2026): league celebrations, League Statistics Center, award races, 3D players
Full report: `data_src/V19_LEAGUE_STATS_AWARDS_PLAYER_MODELS.md`.
- **New files:**
  - `js/league.js`: the season database for career mode. Leaderboards, races and season-end awards all read it.
  - `js/statsui.js`: LEAGUE STATS and AWARD RACES tabs (`LSTATS`).
  - `js/char3d.js`: procedural signed-distance meshes, 20-bone rig, level of detail, worker and IndexedDB mesh cache.
  - `js/meshworker.js`: builds meshes off the main thread.
  - `js/player3d.js`: three.js renderer, materials, posing, quality governor.
  - `js/vendor/three.min.js` (r149, MIT) and `THREE_LICENSE.txt`.
- **Changed files:**
  - `celebrate.js`: `CELEB.LIB` per league. The controller rejects celebrations outside the league's library.
  - `match.js`: menu built from the library.
  - `fr_sim.js`: added yards after catch, pressures, kickoffs, punt net and punt returns.
  - `nfl.js` / `college.js`: new tabs, games recorded into the database, sims through `LEAGUE.sim`, awards from `LEAGUE.finalize`.
  - `render.js`: 3D layer, with 2D figures as the fallback.
  - `career.js` / `replay.js`: "Player models" setting.
  - `css/style.css`: v19 block.
- **Rule:** nothing may keep its own copy of season stats. Query `LEAGUE` (`players`, `teams`, `race`, `line`).
- **Mesh cache:** bump `CHAR3D.VERSION` whenever a mesh field changes, or old IndexedDB meshes will be served.
- **Tests:**
  - New: `tests/celebtest.js` (55 checks), `lgtest.js`, `lsui.py`, `lsui_season.py`, `gov.py`, `lineup.py` (3D lineup and close-ups), `meas.py`.
  - Regression: `run19.sh`.

## v18 (Dec 14, 2026): celebrations, animation states, rule-book penalties
See `data_src/GAMEPLAY_PENALTIES_CELEBRATIONS.md` for the full report (bugs, states, catalog, rates, NFL/NCAA/NFHS rules, enforcement, AI, tests, limitations).

**Done:**
- `js/celebrate.js`: animation state machine with posture falls and pose-specific get-ups, plus a celebration controller (Heisman, team, dance, ref).
- `js/penalties.js`: 41-foul catalog with per-opportunity rates calibrated to 2024 NFL / D-I totals, enforcement engine, expected-points accept/decline, referee card.
- The engine detects each foul only in its real situation.
- Career, franchise, multiplayer and both simulators share the rules.

**Next:**
- Multiplayer human accept/decline sync.
- Live punts, then fair-catch interference.
- Expected-points model with clock and score.

## v17 (Dec 14, 2026): Madden 26 NFL data + real CBC roster

**Done (all verified by tests):**
- **One NFL database** (`js/madden_data.js` + `js/nfldb.js`), built from the Madden NFL 26 final ratings: 1,967 players, 32 teams, 36 mapped attributes each.
  - Used by career NFL games (lineups/ratings via `rosterFor`), the multiplayer team list and lineups, franchise rosters (Madden OVR at the start, 0 drift), NFL teammate stats, the career league team strengths, and player search/reprise ("keep ratings" loads the Madden attributes).
  - Full reports are in `data_src/madden/REPORT.md` (A–E), with `comparison_report.md` alongside.
- The engine now uses zone coverage (ZCV).
- **CBC roster** (`data_src/cbc_roster_2026.txt` → `js/cbc_data.js`): all 105 players with real number, position, class, height and weight. Coach: Scott Pingel.
  - The depth charts (QB1–4, WR1–18, OL1–19 and so on) and position battles come from it.
  - Any CBC player can be searched and started with his identity kept; all 105 were tested.
  - Underclassmen now play multiple HS seasons (`HSDEPTH`): Jr → Sr, then recruiting and college. Their class year flows to the college calendar.

**Not done / limits:**
- The sources have no NFL ages, dev traits, contracts or draft history for most players, so those stay generated and are flagged in `p.est`.
- 1,688 jersey numbers are assigned, not real.
- OL spots: 53 come from the site; the rest are classified (KC and BUF each have one G/T swap).
- Long snappers are not imported.
- College rosters are unchanged: Madden has no college data.
- To move to Madden 27 (2026 season): re-extract, then run `python3 data_src/madden/build_madden.py`.

**Tests run (3 passes each, 0 page errors):**
- cbc.py: 105/105 reprise; Walker has 2 HS seasons.
- v15, accept.js, fr1–3, v13, mpmix (NFL lineup with Madden ratings).
- rp (Arch Manning; McConkey with Madden ratings), ol, staff.
- A Node franchise season plus offseason: roster sizes 54–60.

## 1. Audit summary: what existed before this session

| Area | State before v16 |
|---|---|
| Franchise Mode (`fr_*.js`) | Already deep. It had:<ul><li>College Dynasty, NFL Franchise and Connected Universe modes</li><li>A play-by-play league simulator, schedules, polls, the CFP, bowls and NFL playoffs</li><li>Awards, records and retirements</li><li>Recruiting, the transfer portal and NIL</li><li>Staff, the coaching carousel and jobs</li><li>The salary cap, contracts, restructures and the franchise tag</li><li>Free agency, trades with AI evaluation and counters</li><li>A draft with a war room, scouting and interviews</li><li>Dialogue scenes and owner/AD meters</li></ul> |
| Career Mode (`career.js`, `college.js`, `nfl.js`) | <ul><li>HS → college → NFL, with college and NFL starts (v15)</li><li>Team stats and competition periods (v15)</li><li>An NIL/money shop in college and a boosts/perks shop in the NFL</li><li>Contracts, free agency and retirement in the NFL</li></ul> |
| Real data | <ul><li>`real_data.js`: 31 college programs from Ourlads, 8 of them with full rosters and 23 with two-deeps, plus the 2026 AP Top 25 and the Heisman finalists</li><li>`rosters.js`: NFL starters for all 32 teams and the CBC roster</li></ul> |
| Branding | <ul><li>`brand.js`: stadiums for every team</li><li>Helmet, mask, stripes and pants for about 18 teams; all other teams use their real colors</li></ul> |
| Multiplayer (`mp.js`) | College-only or NFL-only 1v1, online through a WebRTC → Firebase RTDB relay |

## 2. Implemented in this session (Done)

1. **Draft classes for the next three years come from real players.**
   - When a universe starts in 2027, a **2027 NFL Draft** runs first (`FRNFL.realDraft`). Its pool is the real 2026 college seniors plus the juniors good enough to leave early. All 224 picks go to NFL rosters, the undrafted players become free agents, and rosters are cut to 53.
   - Every returning real player then moves up a class. The 2028 and 2029 classes are therefore the real 2026 juniors, sophomores and freshmen.
   - Real programs refill the spots their seniors left with generated depth.
2. **Future Draft Classes big board** (Franchise → Draft tab, outside the draft):
   - Lists the next three drafts, each ranked by a projected grade: current rating plus expected growth, seen through your scouts.
   - Filters by position, marks real players as REAL, and lets you star players onto your board. Starred players carry into the live draft board.
   - **In-season scouting**: +3 scouting points every week, and 4 points per scouting trip.
3. **Teammate stats come from the real play-by-play.**
   - Every play now writes a record to the game: live engine plays (with the jersey numbers of the receiver, ball carrier, tackler, interceptor and so on) and simulated snaps. The career Team Stats tab builds the team box score from those plays.
   - Real teammates who made the plays get the credit; the rest is shared out by depth. Your own numbers are never double-counted.
   - In tests, team passing equals team receiving, and touchdowns match exactly.
4. **Mixed college/NFL multiplayer.**
   - The lobby has a **COLLEGE + NFL** option. All teams appear in one grid with logos, plus ALL/NFL/COLLEGE filters.
   - Three balance modes: Standard (college −7), Competitive balance (same scale) and Custom (a host-set handicap for each side).
   - Mixed games use NFL rules unless both teams are college. College rosters use real names where the game has them.
   - Tested: Ohio State vs the Chargers kicks off with the right QBs, uniforms and end zones.
5. **One logo system for every team** (`BRANDING.logo`).
   - Original badge marks built from each team's real colors and abbreviation, in five shapes, with stripe bands from the uniform data. They are not copies of trademarked logos.
   - Used in franchise crests everywhere, the multiplayer picker and VS bar, the career hub headers (HS, college and NFL), the player database, and the future draft board.
6. **Depth charts with several starters.**
   - `DEPTH.rank` turns the grade gap into a chart rank: WR1–WR5, RB1–RB3, DE1–DE4, LB1–LB4, CB1–CB4, QB1–QB2, and LT/LG/C/RG/RT for the line.
   - Rank sets the starter/backup role. Your share of targets, carries, sacks and tackles in simulated snaps scales with rank (WR3 gets 62% of a WR1's targets).
   - Labels show in the career header and on the depth card.
7. **Reprise the role (player database).** The title screen has **PLAY AS A REAL PLAYER**.
   - Search 3,000+ players: the CBC roster, real college rosters and NFL starters. Filter by level, team and position.
   - The profile card shows his logo, an avatar, position, class, size and starter status. You keep his estimated ratings or customize them, and choose an archetype and a slot.
   - **HS**: starts his CBC season.
   - **College**: joins his team in his real class, with earlier seasons filled in as estimates. A real starter keeps his job (tested with Arch Manning, who starts at QB1).
   - **NFL**: a veteran on his team, past the draft, under contract (tested with Ladd McConkey, WR1 for the Chargers).
8. **Offensive line career position** (`oline.js` plus the engine).
   - Choose OL at creation (LT/LG/C/RG/RT) or reprise a real lineman.
   - In live games you control your lineman. You lock onto a defender by contact. Your assignment has a red ring at the snap.
   - Hold toward him to anchor or drive. Space = punch, which stuns him briefly and makes him much less likely to shed. Drive a man 2+ yards on a run for a PANCAKE.
   - Stats tracked: snaps, pancakes, key blocks, sacks allowed and pressures allowed. Each snap is graded.
   - Simulated snaps use PBK/RBK.
   - OL also has a competition-period drill, an extra-reps drill, an award (Outland Trophy), an aging curve and a contract value.
9. **Your Team (staff).** New tab in college and NFL careers.
   - **NFL hires:**
     - Agent: standard, or a power broker (+6% / +12% on offers and better odds on big asks).
     - Business manager: +energy and +Brand every week.
     - Financial advisor: returns on your cash each season and a better take-home share.
     - Marketing rep: +35% endorsement income, minus his 10% cut.
     - PR rep: your Brand drops at most 1 point a week.
   - **College hires:**
     - NIL agent: +25% NIL income, minus a 10% fee.
     - Academic tutor: +3 energy every week.
     - Personal skills trainer: +1 skill point every week.
     - Media coach: +1 Brand every week.
   - Fees and retainers really come out of your cash.
10. **Franchise home: Front Office card** (NFL): cap space, next year's picks (with traded-in picks shown), roster count, team morale, injuries and chemistry.

## 3. Partially implemented

- **Real rosters for every program.**
  - 31 programs are real. Other FBS/FCS teams are generated.
  - NFL teams have real **starters** only; depth and practice squads are generated.
  - No public source publishes ratings, so all real-player ratings are estimates from AP rank, starter status and class.
- **The 2027 draft is AI-only.** It runs before your tenure, so you can't make picks in it. Adding a "Start at the 2027 Draft" option would mean starting the flow in the offseason phase.
- **The 2030 class (third future year) is mostly generated**, because it comes from the 2027 high-school recruiting class. Adding real 2027 recruit rankings would fix it.
- **Logos and uniforms.** These are original marks, not licensed logos (on purpose). Specific helmet, stripe and pants designs exist for about 18 teams; the rest use team colors on a generic template. There are no alternate uniforms yet.
- **OL on special teams.** OL snaps on FG/PAT/punt units are **simulated**. The engine's FG unit uses slots OL-4…OL4 and the kick is user-driven, so OL users don't play those snaps live yet.
- **Reprise avatars.** They are generated faces, not likenesses. A real NFL player's college history is unknown, so his college line reads "college".
- **Depth ranks.** These come from the grade gap, not from comparing against each named teammate's ratings. Position battles are still one-on-one against a single rival.

## 4. Not done (and why)

- **Licensed logos and photos.** Not legally usable. The game uses faithful original substitutes.
- **Historical rosters.** No source was loaded this session.
- **Franchise relocation/rebranding, Hall of Fame, coaching trees and waiver claims.** These are not started; there was no time this session.
- **A draft clock / mock-draft page in the franchise draft.** The war room and board exist, but there is no timed clock or published mock draft.
- **Player comparison screen (side by side).** Not started.
- **Practice-squad and IR management screens in franchise.** The data exists (injuries, cutdowns); dedicated screens do not.

## 5. New interconnected systems

- `REAL_CFB` / `NFL_ROSTER` / `CBC_DEPTH` → used by **PLAYERDB** (career search), **FR.fillReal** (franchise), **ROSTERS.slots** (in-game names for career and multiplayer) and **TEAMSTATS** (teammate names). It is one source of truth.
- `BRANDING.logo` / `BRANDING.dress` / `STADIUMS` → franchise, career, multiplayer and the uniforms on the field.
- `M.box` (play-by-play in `MATCH.applyResult`) → **TEAMSTATS** credits real teammates.
- `DEPTH` → career depth labels and roles, and simulated usage in `MATCH.simSnap`.
- `STAFF` → the NFL weekly pay step (`nfl.js`), negotiations, `nextSeason`, and `NIL.week`.
- `FRNFL.realDraft` → `hist.drafts`, NFL rosters and FA; `futureClasses` → the draft tab and `U.user.fboard` → `startDraft`.

## 6. Files

**New:** `js/playerdb.js`, `js/oline.js`, `js/staff.js`, `DEVELOPMENT_HANDOFF.md`

**Changed:**
- `js/engine.js`: user lineman, block leverage, play box and OL grading
- `js/match.js`: play box, OL slot, OL simulated credit, depth-share usage
- `js/render.js`: assignment ring
- `js/teamstats.js`: DEPTH, box-based credit, blocking table
- `js/brand.js`: logo system
- `js/mp.js`: mixed league, balance, logos
- `js/fr_core.js`: `topup`, real-draft hook
- `js/fr_nfl.js`: `realDraft`, future-board carryover
- `js/fr_ui.js`: crest via `BRANDING`, front-office card
- `js/fr_ui2.js`: future classes board
- `js/fr_league.js`: in-season scouting points
- `js/college.js`: depth ranks, reprise starter rule, staff tab, logo
- `js/nfl.js`: depth ranks, colName, quiet begin, staff, logo
- `js/career.js`: title button, OL line spot, staff actions, logo
- `js/nil.js`: NIL agent and staff week
- `index.html`
- `css/style.css`

## v28 (Dec 16, 2026): faces, hair, tattoos, correctives, hands, cloth response
See the v28 section of data_src/V27_PLAYER_MODEL.md. Blender: v27.py (extra_keys, build_hair, corrective_lift, cut_jersey_tail), export.py wiring. Runtime: PM.drive (per-frame correctives/hands/cloth), PM.clothify (jersey), tattoo ink in musclize, APPEAR.tat fields (appended after older draws).

## v27 (Dec 16, 2026): player model overhaul
See data_src/V27_PLAYER_MODEL.md. Blender changes live in tools/blender/v27.py (imported by stage2.py) and export.py (`nearest_keys`); runtime in playermodel.js (sRGB colours, skin shader, shadows) and player3d.js (shadow maps). Asset id rtg-player-v27-blender.

## v26 (Dec 15, 2026): title screen restored
- Title screen markup and CSS are back to the v23 layout. The version tag is no longer inside `.title-screen` (any extra child there breaks its grid); it's `#gameVer` in index.html, a fixed bottom-left overlay shown only while the title screen is up (`body:has(#app:not(.hidden) .title-screen)`), text from `GAME_VERSION`.

## v25 (Dec 15, 2026): stadiums, defensive camera, DE difficulty
- **brand.js** `STADIUM_FX` profiles (shape bowl/horseshoe/sides/hs, cap, track, turf, ez checker, hedge, scene, hill letters) + `BRANDING.venue(base, abbr, level)`; used by match, mp, attract and franchise venues. High-school fields default to bleachers + track + trees.
- **render.js** `horizon()` (trees / mountains / skyline / lake / upper-deck band), `landmarks()` (hillside letters), `hedge()`, `trackCol()`; HS bleachers (home 8–92, visitors 25–75, plank lines, press box, corner light poles); horseshoe skips the x < 0 end stands; checkerboard end zones; scoreboard text no longer overlaps.
- **Camera**: `follow()` uses a critically damped spring with speed (24/18/9 m/s) and acceleration caps; the defensive anchor and the pass cam ease from QB to catch point over the flight. `RN._camT` holds the last target and branch tag (debug).
- **engine.js** `diffHs(S)`: user-DE speed boost, AI QB hold, passive shed rate, rush-move odds/cooldown/stun and QB pressure release all scale with difficulty (Varsity/MP unchanged). Bot sack rate per pass rush: ~5% Varsity/All-American, ~2.5% Heisman.
- Title screen: `.t-ver` is absolutely positioned (it was taking a grid cell and pushing the menu into the next row).

## v24 (Dec 15, 2026): live practice, NIL offers, press & trades, helmets, 1 v CPU
- **practice.js** (new): position battles run as live reps in "<team> Indoor Practice Facility" (dome walls/ceiling in render.js `domeSky`/`domeWalls`). `PRACTICE.run(C, done, {n, kicker, combine})` is also used for extra reps (arcade.js `practice`) and the Combine position workout (nfl.js). DE battle is easier (+4/week, rival grows slower, threshold 8).
- **drill3d.js** (new): combine/weight-room arcades keep their meters as a bottom panel (`.mbox.arc3d`) while DRILL3D drives the 3D player (run/jump/lift poses). A token guards stale teardown.
- **nil.js** NIL market model (`hsOffer`, `portalOffer`, `takeDeal` → `C.nilDeal`), recruiting table NIL column, portal offers; `STAFF.weekly` feeds WEEKLY OUT (college + NFL MONEY tab).
- **press.js** (new): `TRADE` (request, deadline week 9, suitors, executes and rebuilds the schedule) and `PRESS` (benched / losing streak / big game / coach fired / trade pressers with trust, chemistry, bench and trade effects).
- **college.js** draft projection blends last season and is floored at last season-end score −2.5 unless the new season averages < 64 over 3+ games.
- **career.js/match.js/engine.js** `PACE_CAPS` pace governor scales AI/pass defense and the DE rush focus when season paces pass record levels; backups get harder snaps; sim sack credit reduced.
- **playermodel.js**: `shapeHelmet` sculpts the shell at load (longer oval, front flap, centre rib, rear shelf); `helmetMat` projects a team monogram/number decal over the ear in the shader (bind-space, UV-independent); shell painted in true colours; `musclize` adds bind-space muscle bump shading to the skin. No model files changed (asset manifest untouched). `BRANDING.dress` now sets `uni.abbr`.
- **mp.js**: PLAY VS CPU (`startCpu`, `cpuPick`, `CPUC` coach); engine mp block skips the CPU side's human man (`setup.mp.cpu`). Dead `puntMeter` removed.
- `GAME_VERSION` in util.js is shown on the title screen: bump it with every pushed update.

## v23 (Dec 15, 2026): special teams, defense, clock, 1v1 parity
- **Rendering guard:** `PM.REQUIRE` + `js/assets/asset-manifest.json` + `tools/assets_check.py` (package.py refuses to build if it fails). The governor never drops to 2D; a bad pose isolates one character (`ch.err`), repeated faults pause with a visible notice (`P3D.notice/fault/retry`). Portraits (`P3D.portrait`) render the 3D model off-screen for cards, depth charts and battles; `APPEAR.player` picks it.
- **Identity:** `js/jersey.js` (JERSEY rules + audit, TEAMROSTER full/special units), `js/numbers_data.js` (verified NFL numbers, built by `data_src/numbers/build_numbers.py`), audit at `data_src/numbers/audit_report.json`. AI ratings are seeded by roster `ap`. Sub-package slots NB / DIME / DOLLAR / LB4 / DL5 / DL6 come from the depth chart.
- **Looks:** the default look is a stable placeholder from the roster identity (never inferred from name/position/team). `APPEAR.setLook` stores real looks per device under `rtg_appear_ovr` (saves untouched); `APPEAR.editor` opens from `[data-look]` buttons (depth chart, player card).
- **Special teams:** `js/special.js` (ST): return calls (`RET_CALLS`, `PR_CALLS`), assignments, coverage lanes, punt build/meter/operation/flight, FG operation, AI kicker, `voluntaryDown` (V key). Engine routes kickoff/punt/FG through ST; returns tuned to ~22 yd kickoff / ~7 yd punt returns, TD ≤1–2% (`tests/return_bench.py`, `tests/punt_bench.py`, `tests/fg_timing.py`).
- **Trick plays:** `TRICK_PLAYS` (playbook.js) with formations PUNT_FAKE / FG_FAKE / WILDCAT (`ident` maps engine slots to special-teams roster slots), `play.direct` direct snaps, `stDefense` (return/block unit look), fake recognition (`setup.fakeAlert`, `p.fakeFooled`). `PLAYLOCK.trickOK` gates them. Fixed the weak-arm throw solver (min-speed arc).
- **Defense:** `DEF_FORMS`, `DEF_CALLS` (cat man/zone/match/blitz/prevent), `DEF_ADJ`; engine `alignDefense`, match zones (`A.match`), delayed rush (`A.delay`). `js/defart.js` draws cards from the engine's real alignment; `CALLER.defForm` subs by offensive personnel. Cameras: `RN.defCam/defMode/ballCall/kickBlockCam`.
- **Clock:** MP `burn/spike` (chew clock on by default in 1v1: 28 s walk-up, :12 play clock; no-huddle 7 s), career `huddleBurn/spike`, two-minute warning in `MATCH.tick`.
- **1v1:** return-call and punt-return choices, live punts, trick + goal-line tabs, defensive playsheet, referee card with accept/decline for whichever player is offended (`pen`/`penPick`), replays (`REPLAY.stop`, `MP.maybeReplay/replayLast`), celebrations (`celebMenu`/`celebPick`, poses in `meta.cel`). The same-computer button is gone (`tests/retired/mp1.py`).
- **Tests added:** return_bench, punt_bench, fg_timing, vkey, trick, cams/cams4, playsheet, defsim, clock, mppen, mpceleb, look, engbench, render_regress, identity, portraits.

## v22
- **Stacking:** layers for an in-flow canvas (match `#field`) have no z-index and come right after the canvas, so later UI siblings (`#presnap`, `#banner`, `#pause`, HUD) paint over them. Never give the 3D layers a z-index above UI panels.
- **Pre-snap:** `preSnapUser` sets the render-only `u.preV`. A3 and `RN.player` use it in the pre phase, and the gameplay velocity at the snap is unchanged.
- **P3D.render** returns null for a detached canvas, because the title play can tick once after leaving the page and a throw there used to disable 3D for the session.
- **Weight room:** `CAREER.LIFTS` holds the 9 lifts. New `ARCADE` types are `t_hold` (charge and release), `t_balance` (A/D tilt control) and `t_rhythm` (beat markers, `alt` for alternating keys); the scenes are clean, tire, deadlift, carry, boxjump and ropes. A lift with `trains: [attr, attr2]` raises that attribute instead of Strength, and `sec` limits the secondary pool. Stick-figure angles: the figure faces right, thighs are positive (forward) and knees negative. Tests: `tests/lift2.py`, `lift3.py` (rewards, optimal hold), `lift4.py` (scene shots).

## v21 — rendering lifecycle, animation, performance (see data_src/V21_ANIMATION_RENDER_PERF.md)
- **Scene ownership:** `P3D.host(cv)` gives each 2D canvas (title `#attract`, match `#field`) its own scene, camera, character map, ball and overlay. One shared `THREE.WebGLRenderer` is attached to the drawing host (`P3D.attach`). Do not create renderers per screen: three.js keeps dispose listeners on shared materials and geometry, which retains dead renderers.
- **Watchdog:** a canvas hidden or detached hides its host at once; after 3 s off-screen (or when detached) `P3D.release(cv)` frees its characters. `ATTRACT.stop()` releases its host.
- **Rig reuse:** characters are keyed by slot and identity (`P3D.ident`); new play objects reuse the rig. `PM.release(rig)` frees the skeleton plus the body colour buffer, and per-player materials are refcounted (`PM.use`/`PM.unuse`, prefixes in `PM.OWN`).
- **Animation:** `js/anim3d.js` (`A3.pose(ch, rig, S, X)`), with X = player frame {px, py, pz, c, s, sc, sole, yaw, dt}. The engine provides render-only tags `p.rushAnim {k, t, side}`, `p.beatT`, `p.missT`.
- **2D text:** use `RN.txt(g, text, x, y, size, weight, fill, stroke, lineWidthFactor, family)` for anything drawn every frame at varying size.
- **Tests:** `tests/render_test.py` (UI containment and lifecycle), `tests/anim_test.py` (contact sheets plus foot metrics), `tests/bench.py` (frame time, CPU split, draw calls, heap, lifecycle), `tests/leak.py` (object retention), `tests/live3d.py` (played match screenshots).

## 7. Testing (this session)

All tests are in `/home/claude/tests`; run them with `python3 <file>` while `python3 server.py 8123 --no-browser` is running.

| Test | What it covers | Result |
|---|---|---|
| `v15.py` | <ul><li>College walk-on start</li><li>Competition period</li><li>A full season of team stats (box-based; passing equals receiving, TDs match)</li><li>NFL start</li><li>HS start</li><li>Separate franchise saves</li></ul> | pass ×3 |
| `rp.py` | Reprise Jaleel Walker (HS), Arch Manning (college QB1) and Ladd McConkey (NFL WR1, through camp) | pass |
| `ol.py` | 14 live OL snaps at LT: snaps, key blocks and pressures recorded and graded | pass, 0 errors |
| `olseason.py` | Two simulated college seasons as an OL | pass |
| `staff.py` | NFL agent, marketing and advisor hires; college NIL agent and tutor effects | pass |
| `mpmix.py` | Ohio State vs Chargers mixed online game: 110 logos, correct QBs, kickoff, relay frames | pass |
| Node checks | The 2027 real draft (224 picks; No. 1 is Jeremiah Smith), real-team class aging, future classes | pass |
| `fr1.py` / `fr2.py` / `fr3.py` / `accept.js` | Franchise regression: full seasons, offseason, draft and the connected universe | pass ×3 |
| `v13.py` / `mp4.py` | Earlier career and relay multiplayer regression | pass ×3 |

## 8. Known issues

- Team points in the team box can differ from the final score by a few points when *your* simulated stats include more TDs than the score allows. Team totals still add up.
- The high-school OL "season sim" harness advanced seasons without the normal offseason flow; use the UI path to check multi-season OL careers.
- Real-player ratings are estimates and favor QBs at top programs. As a result, the 2027 draft takes QBs heavily in the top 10.
- Reprised NFL veterans get an estimated contract (APY from OVR), not their real deal.

## 9. Next session: do these first

1. Make OL special teams live: an AI kicker with the user on the FG/PAT unit (map LT→`OL-2`, LG→`OL-1`, C→`OL0`, RG→`OL1`, RT→`OL2` in `buildFG`).
2. Add a "Start at the 2027 Draft" franchise option: run `realDraft` interactively, with the user's picks, a draft clock and a mock draft.
3. Fill NFL depth from real 53-man rosters (data source needed) and add college depth for more programs.
4. Add a player comparison screen and practice-squad, IR and waiver screens to franchise.
5. Add a 2027 recruiting class (real top-300 recruits) so the 2030 draft class is real.
6. Add alternate uniforms and specific designs for the remaining teams in `BRAND`.

## 10. Launching

- **Locally:** run `python3 server.py` (default port 8000, with save API) and open the printed URL.
- **GitHub Pages:** upload the flat build (`road2glory_vXX_github.zip`) to the repo root.
- Online multiplayer and cloud saves need a signed-in account. Both players must be signed in.

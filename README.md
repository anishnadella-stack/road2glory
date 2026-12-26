# Road to Glory: Gridiron — v42

A College Football 26–style Road to Glory career game that runs locally in your browser.
Stage 1: senior season at **Christian Brothers College HS (CBC Cadets)** → recruiting → Early Signing Day → graduation → freshman move-in.
**v42:** mobile / desktop parity pass. Every screen (menus, Road to Glory at every level, the weekly agenda and decisions, franchise, 1v1 menus, settings, saves, pregame, gameplay HUD and touch controls, pause, postgame) was checked at 15 screen sizes from small phones to 1080p. Fixes: the in-game stamina bar and objectives no longer overlap (they share one HUD column on PC and sit apart on phones), larger touch targets for sub-tabs, segmented buttons, franchise table buttons, league filters and situational game buttons, the 3D-renderer notice no longer covers dialog buttons, and negative stat changes no longer stretch across the trust history.
**v41:** your career is built around your week. Home opens on a game-week checklist (weekly agenda, decisions waiting, position battle, extra reps, weight room, then the game), and a week bar on every career screen shows how far along the week is and what to do next. The weekly agenda is now a Monday–Sunday planner: your hours laid out over the days before game day, activity cards you tap for a full breakdown (what it is, when it happens, benefits and tradeoffs per hour straight from the game's own formulas, requirements like film hours or GPA eligibility), meters for energy, academics, coach trust, chemistry, brand and skill points showing now → after the week, and a LOCK IN WEEK PLAN step. Story decisions are choice cards: pick one, confirm it, see the outcome. After each game a Week in Review shows what was scheduled and completed, the decisions you made, what changed (OVR, skill points, trust, energy, GPA, brand, chemistry, depth) and what's next. Same screens on PC, tablets and phones; older careers load as they were.
**v40:** a visual overhaul of stadiums and the field (looks only — gameplay, controls, ratings, saves and 1v1 are unchanged). Stadiums now have a style that fits the venue: big open bowls, multi-tier stadiums, modern NFL stadiums with ribbon boards and suites, partly roofed stadiums, high-school bleachers — and real domes, retractable roofs (closed for indoor games) and translucent canopies with roof trusses and catwalk lights instead of an outdoor sky. Crowds are dense, varied and move with the game; decks have aisles, walkways, tunnels and LED fascias; light towers glow at night; bigger video boards. The grass has real texture, yard numbers have arrows and fade in the distance, goalposts are padded goosenecks with wind ribbons, and a light atmospheric haze gives the stadium depth (matched on the 3D players). Works on PC and phones; the graphics setting scales it.
**v39:** the first time you open the game on a touchscreen — even with an existing account — it offers the interactive touch tutorial (and again before your first kickoff if you put it off). The tutorial is the same one as on the computer, rebuilt around the touch buttons for every position, including a new offensive-line tutorial: you try each control on the field and it moves on when you've done it (tap-the-field snap and touch-a-receiver throws included). Tackling steps leave the tackle to you, catching steps send the ball your way.
**v38:** plays on phones and tablets at the same link. On a phone, turn it sideways (phones play in landscape; held upright the game asks you to turn it and pauses). A floating stick goes under your left thumb; on the right only the buttons the moment needs appear — SNAP (or tap anywhere on the field), HOT ROUTE and AUDIBLE before the snap; coloured receiver buttons 1–5 with their routes while you can throw (hold for a bullet, tap for touch, or touch a receiver's badge on the field); JUKE / SPIN / STIFF ARM / TRUCK / HURDLE plus DIVE · PROTECT · PITCH with the ball; CATCH / HIGH-POINT / SECURE / RUN AFTER with it in the air; TACKLE / DIVE / STRIP / SWIM / BULL / PLAY BALL / PICK / SWAT on defense; three taps for the kick meter; FAIR CATCH on punts; ❚❚ and 🎥 at the top. Weight-room drills get touch buttons, the tutorial and Practice explain the touch controls, menus are rebuilt for phones (career sections on a side rail, one-tap postgame sections with CONTINUE always on screen), and new title entries for Quick Play, Practice and Settings. Graphics: Auto / High / Balanced / Low / Classic 2D. Sign in with Google (or email); "Add to Home Screen" launches it full screen like an app. Same account and saves on every device. Quarterbacks can now throw while being sacked: a rusher who gets home grabs you for a split second first — get it out and you might save the play, but the ball can be knocked loose and throws from the grasp flutter, die short and get picked more often.
**v37:** a new broadcast-style postgame: the final score with both teams' logos and records, your stat line as big tiles for your position with a game grade, what changed this week (OVR, ratings, coach trust, recruiting/draft stock, NIL — click any row to see why), a scoring timeline with the running score, team stats as comparison bars, "Around the program" news, and an Up Next card with one CONTINUE button (Enter works). The same look now carries the pre-game screen, the dashboard's next-game card and the bye-week summary.
**v36:** saves can no longer overwrite each other. Every career and franchise has its own permanent save identity and slot; new careers only go into an empty slot (when all are full you choose what to delete — with a confirmation, and the last 3 deleted saves can be restored); autosave only writes to the career's own slot, in order, and never replaces newer progress (from another window or computer) with an older copy; every save keeps its previous version, so a failed or interrupted save can't destroy the last good one; a damaged save is never replaced and can be restored from its backup; a small indicator shows Saving… / Saved / sync pending / failed. In career mode the head coach now makes the extra-point / 2-point call (you're a player, not the coach).
**v35:** a successful 2-point conversion is now scored, called and shown as a conversion (never as a touchdown) in every mode, and the Road to Glory career has a new interface: a career dashboard with your 3D player, sections (Home · My Player · Team · This Week · Season · Career), a weekly agenda that shows exactly what each hour will do before you commit, a player profile with grouped attributes and upgrade confirmations, depth chart and coach-trust screens, a pre-game screen with game objectives (+1 skill point each), a compact objectives tracker and drive summaries in game, a full postgame summary (scoring summary, team stats, objectives, what changed this week), a season dashboard and a career timeline.
**v34:** overtime and 2-point tries are played live in career (NFL, college and high-school rules), one shared game-flow engine for career, franchise and 1v1, catches must survive the hit and the ground, gang tackles, a CPU that learns your tendencies and makes smarter 4th-down / clock calls, 1v1 version check plus pause-and-resync on dropped connections, controller support, a developer performance overlay (`?perf=1`) and a regression suite in `tests/`.
**v33:** camera system rebuilt (Broadcast, End Zone, All-22, Wide, Zoom and position cameras; O to switch), directed instant replays with slow motion and a scrub bar, replay review and coach's challenges that can overturn calls, subtle hidden momentum, smoother position-specific animation, game-aware lighting and a cleaner scorebug.
**v32:** real sidelines — no catches out of bounds or past the end line (two feet in the NFL, one in college/HS), players stay in bounds on routes and coverage, ball carriers get out to stop the clock late.
**v31:** performance and reliability pass — faster model download (compressed, parallel, no failed requests), smoother 3D on smaller windows, smoother online play for the joining player, and bug fixes (draw-play handoff, drill key handlers).
**v30 (1v1):** defensive cameras built around your position (CB sees his receiver, S the deep field, LB the backfield, DE the tackle he's beating, DT the interior), live controllable onside kicks (left / pop / right, 10-yard and first-touch rules), Victory Formation with a real kneel, the Tush Push (pile physics with forward progress), and a 1v1-only trick-play book (Philly Special, flea flicker, double reverse, reverse pass, halfback pass, fake handoff boot, fake pass delay, end around, hook and lateral, Statue of Liberty, fake QB sneak, double / reverse / triple laterals) with diagrams, assignments and risk tags.

**v29:** jersey names back at every level (high school included), one consistent skin tone near and far, a rebuilt football (pebbled leather, panel seams, laces, college/HS stripes), toss sweeps that are real pitches (the ball flies, the back has to catch it, it can be bobbled or hit the turf), failed handoff exchanges, bobbles, peanut-punch strips, hit-stick tackle variety, contact-based pass interference / illegal contact, pass-breakup and interception animations, fumble scrambles, size- and strength-dependent stiff arms and trucks with diminishing returns against several defenders, a ball-tracking defensive camera plus PASS BREAKUP OPPORTUNITY, thrown penalty flags with the offender acting out the foul and the referee's signal, and a coin toss (with animation) to open 1v1 / 1vCPU games.

**v28:** more face variety, locs and long hair under the helmet, tattoos, corrective shape keys so the jersey doesn't stretch under raised arms, open/fist hand poses driven by gameplay, pose-driven jersey folds, and no more jersey showing through the pants in a stance.

**v27:** player model overhaul in Blender — athletic anatomy (MakeHuman muscle targets on arms, shoulders, legs, neck), jerseys that drape over bigger shoulder pads instead of printing muscles, smoother pants, relaxed gloved hands, a better-fitting helmet; accurate team colours on socks/sleeves/gloves and consistent skin tones; skin micro-detail; real-time player shadows. See data_src/V27_PLAYER_MODEL.md.

**v25:** stadiums with real character (CBC's field: red track, aluminium bleachers and press box, tree line, the C B C hillside; horseshoe open ends, Neyland's checkerboard, Georgia's hedges, Boise's blue turf, mountains, skylines and lakes beyond the rim); smooth defensive cameras (spring-damped, speed-limited, throws eased in); user pass rushing tuned by difficulty; title screen layout fixed.

**v24:** position battles are live practice periods in an indoor practice dome (QB 7-on-7, WR catch drill, HB inside run, DE pass-rush reps, LB run fits, CB man coverage, K field-goal ladder); combine drills and weight-room lifts show your 3D player running, jumping and lifting in the facility; NIL money shown on every recruiting and transfer-portal offer (scaled to public On3 / portal market data) and paid out when you sign; NFL trade requests and press conferences whose answers move coach trust, playing time and trades; your team's fees counted in weekly spending; draft projections hold from season to season unless you play poorly; dynamic difficulty when stats run past realistic paces, and harder garbage-time reps for backups; speed-shell helmets with team-coloured side marks, and muscle definition on the arms; 1 v CPU in head-to-head; version shown on the title screen.

**v23:** special teams rebuilt — live punts (snap/drop/kick, hang time, fair catch, muffs, blocks, downed/OOB), 7 kick-return and 5 punt-return calls with real blocking schemes, realistic return speeds and coverage, a slower attribute-based kick meter with a real snap→hold→kick operation, a kick-block camera; trick plays (fake punt/FG/XP, wildcat direct snaps, goal-line 2-point set); context-sensitive V (QB slide, returner end-zone knee, give yourself up); position-specific defensive cameras with BALL INCOMING / DEFEND PASS / INTERCEPTION calls; a Madden-style defensive playsheet with 7 fronts (4-3, 3-4, nickel, dime, dollar, goal line, prevent), 20 coverages and pressures drawn from the engine, and pre-snap adjustments; clock management (spike, chew clock — always on in 1v1, no-huddle, two-minute warning); 1v1 replays, celebrations and career-style penalty cards; the 3D model is the only player model, guarded by an asset check, and appears on depth charts, battles and player cards; jersey numbers come from roster records (verified NFL numbers, audit report); a per-device player-look editor.
**v22:** the play-call sheet, banner and pause menu now sit above the 3D players; pre-snap WASD shading animates (shuffle/walk instead of sliding); weight room has 9 lifts on 5 minigame types — new: power clean and tire flip (hold-and-release), deadlift and farmer's carry (balance), box jumps and battle ropes (rhythm) — with jumping/acceleration and stamina training; fixed a bug that could switch 3D off for the session after leaving the title screen.
**v21:** 3D models no longer leak onto the career hub (each canvas owns its own 3D scene, layers bound to their canvas, released when it leaves the screen); new skeletal animation (planted feet, speed-driven stride, backpedal/shuffle, stances, hand-fighting blocks, double teams, swim/rip/spin/bull, wrap-up and gang tackles, stiff arms, catches, timed falls); faster frames (cached field lettering, rigs reused across plays, frustum culling, one shared WebGL context, no texture/material leaks). Report: `data_src/V21_ANIMATION_RENDER_PERF.md`.
**v20:** player models rebuilt in Blender: anatomically modelled athlete (MakeHuman CC0 base mesh), real shoulder pads under a fitted jersey, clean sleeves and collar, helmet with facemasks, position body types, shared by every player.
**v19:** real 3D players (procedural meshes, 20-bone rig, position physiques, faces, hair, full equipment; Settings → Player models), a League Statistics Center and live award races (NFL + college) built on one shared season database, and league-specific celebrations (the Heisman pose is college/HS only).
Stage 2: college career — depth chart & coach trust, 12-game schedule, conference title game, 12-team CFP or bowls, AP poll, Heisman watch, awards, NIL, redshirt, transfer portal, and declaring for the NFL Draft (Stage 3 loads that save).

## What's new in v52
- **Accurate throwing motion and handedness:** right-handers now throw with the right arm on screen. The 3D view is the mirror image of the game's field plane, so every QB was showing up left-handed. A created player's throwing hand also reaches the field now (it used to be dropped when the player was built), and left-handed roster QBs (Penix, Tagovailoa, Gabriel) throw left. The motion itself:
  - In the pocket: the ball is carried high on the throwing side.
  - Loaded: the shoulders close, the elbow sits at shoulder height, the ball is by the ear and the front arm points at the target.
  - Release: the stride foot plants toward the target, the hips fire before the shoulders, and the arm comes over the top.
  - Follow-through: the arm finishes across the body to the opposite hip while the front arm tucks.
  - Everything is mirrored for a lefty.
- **Pressure tightens the accuracy window:** the meter's green zone (and the perfect notch) shrinks as the stadium gets louder. A road crowd counts fully, a home crowd partly, and the Clutch / Mind perks still soften it. Rain, snow, fog and a stiff wind shrink it too. At worst it is 45% of normal, so it is still makeable. Practice and quiet, clear games keep the full zone, and the meter tells you when crowd or weather has tightened the window.
- **Performance and smoothness:**
  - Motion is drawn between the last two 120 Hz simulation steps, so it's smooth on 144 / 165 / 75 Hz monitors and on uneven frames. Physics is unchanged.
  - The field's prop shadows (goalposts, pylons, chains, benches) are cached instead of re-rendered every frame, and the chain is no longer rebuilt and re-uploaded every frame.
  - In Auto, the field's resolution steps down with the players' frame governor on slow machines.
  - No more per-frame callbacks on menus (the touch overlay idles on mouse and keyboard; the 3D watchdog is a timer).
  - A hidden tab pauses a live play and suspends the crowd audio and commentary until you come back.
  - Duplicate thumps and whistles in the same frame are dropped.
- **Fixes:**
  - Touch *tap-to-throw* now lets go inside the green zone; since v51 every tap throw was early and sprayed.
  - The tutorial's scramble step says **V** to slide (C has been dive since v46).
  - The pitch step uses a speed option, so there's a trailing back to pitch to.
  - The dance celebration's shoulder shimmy is back. It had been hidden inside a code comment since v33.
  - Pausing between plays works now (Esc or ❚❚ after the whistle used to do nothing).
  - The short Graphics options (4 / 8 / 12, 60 / 30) are big enough to tap on phones.

## What's new in v51
- **Position-battle passing, fixed for real:** the practice loop never cleared just-pressed and just-released keys, unlike every other play loop. A held receiver key restarted the meter each frame (stuck at 0); a stale release then fired a 0-power lob straight up; and SPACE kept registering, which caused the QB to hurdle. All three are gone.
- **The pass meter is now accuracy, not height:** your throws are always a normal spiral, with the arc set by distance (firm short, more air deep). Release while the marker is in the **green zone** to hit your target; the bright notch is a perfect release, which is tighter still. Early or late sprays the ball and sails it short or long, on the same arc. AI quarterbacks are unchanged. The tutorial teaches the new meter.
- **180° turnover camera flip:** after an interception or fumble recovery, the camera swings 180° around the action (rising a little mid-turn, like a broadcast crane) to sit behind the new offense and follow the return. It flips back if the ball changes hands again and holds through the whistle. Replays and 1v1 are unchanged.

## What's new in v50
- **Fix (position battles and games):** tapping SPACE a second time right after the hike no longer makes the QB hurdle into the air with the ball. Since v48 the ball comes up 0.5 s after the snap call, so a second tap landed just as the shotgun snap reached him. A QB still in the pocket now ignores SPACE; a QB who has scrambled past the line can still hurdle.

## What's new in v49 — the field
- **A real playing surface** (games, practice facilities and field drills): the field is now a 3D ground mesh with a grass shader instead of flat 2D colour stripes. It has:
  - mowing stripes whose light and dark bands flip with your viewing angle (as real ones do);
  - natural colour and density variation;
  - grass blades with depth up close, fading smoothly with distance (no shimmer);
  - lighting from the stadium sun or lights;
  - worn turf between the hashes, in the goal mouths and at the line;
  - divots where players plant hard, cut and go down.
- Indoor practice facilities get artificial turf with rubber infill.
- **Painted markings:** yard lines, hashes, inbound ticks, the 6-ft white border, team-area lines, numbers (facing their own sideline, with arrows), the midfield crest and the end zones are painted into one high-resolution, mip-mapped texture. They take on the grass texture and the lighting, so they read as paint, not stickers. Everything sits exactly on the engine's field coordinates.
- **Equipment:** eight 3D pylons at the end-zone corners (they lean and spring back when a player runs through them); padded gooseneck goalposts with wind ribbons, on the kicking dimensions; the chain gang's rods, the 10-yard chain and the down box showing the current down; team benches, coolers and equipment cases. All of it casts shadows on the turf, and all of it stays outside the field of play.
- **Graphics presets:** quality scales with the preset (texture size, blade detail, prop shadows, render scale). Classic 2D, and software-only graphics on Auto, keep the previous 2D field.

## What's new in v48
- **Throw meter fix:** the meter no longer freezes on screen (and the QB no longer stays in a cocked-arm pose) when the ball leaves his hands without a throw, e.g. a strip-sack, a fumble or the whistle. Holding a receiver key through the snap now throws once the QB has the ball. This applies to games and practice drills.
- **Commentary queue:** one line at a time, and every line finishes. A touchdown during "He's at the 5…" waits and plays right after it. Big moments go to the front of the queue. Colour lines never wait. Duplicates are skipped, and no more than two lines wait at once. Waiting lines are thrown away when the next play starts, when a flag wipes out a score, or when you leave the game. Countdown calls replace each other, so the latest yard line wins. PA and referee lines use the same queue. The next line starts from the speech engine's real "finished" event, with a timer fallback.
- **Snap timing:** SPACE (or the pad / touch SNAP) starts the QB's count immediately ("Set… Hut!"), and the ball is snapped 0.5 s later. Repeated presses don't re-schedule or double-snap, and the snap never depends on audio.
- **Animations finish:** when the whistle blows mid-air (a dive over the goal line, a leap), the player keeps flying, lands, then goes down. Runners coast to a stop instead of freezing, and slides finish. The score registers on the frame it happens; only the banner and ref signal wait for the motion to settle, capped at 2.2 s so a play can't get stuck.

## What's new in v47
- **Slide:** a moving QB slides feet first for 2–3 yards: he leans back on one hand with the lead leg out along the turf and the trail leg tucked, then pops up. The ball is still spotted where the slide began, as in the rules. A QB standing still just goes down.
- **Dive (E):** a real jump: he takes off, lays out flat and lands on his stomach. What kind of dive depends on the moment:
  - **Reach** near the sticks or the goal line: the ball arm stretches out ahead (Superman). The ball, not his pads, sets the spot (about 0.7 yd further), and breaking the plane in the air scores.
  - **Out of bounds** by the sideline when the clock matters (or when you're already heading out): he flies out and the clock stops.
  - **Plain dive** anywhere else, with the ball tucked.
- **AI ball carriers dive too, at every position:** they stretch for the sticks or the goal line when a tackler is about to stop them just short, and dive out of bounds late in a half when the clock matters.

## What's new in v46
- **Stadium crowd:** the crowd is now built from a real stadium recording (a royalty-free Pixabay clip): a seamless "normal crowd" loop plus full cheers on big plays, with the loop stepping back under each cheer. Oohs, groans and the away section are shaped from the same recording. Applause and boos still come from the synthesized crowd, which is also the fallback if the files can't load.
- **QB cadence:** "Blue 42! Blue 42! Set… Hut!" on the field mic before every snap, timed to the real snap. The other team's QB sounds farther away. Can be turned off in Settings › Audio.
- **Booth:** a yard-line countdown on breakaways ("the 20… the 10… the 5… he's going all the way!"), plus original big-play calls for 75+ yard scores, tipped-ball catches, contested touchdowns and long pick-sixes.
- **Replays:** live-ball flags (pass interference, holding, taunting…) get a slow close-up of the foul itself, tagged with the call and the player's number. A play that ends right at the goal line sometimes gets the pylon cam.
- **Play action:** the QB reaches the ball into the back's belly, rides the mesh, pulls it and hides it on his hip; the back folds over the fake and carries it out.
- **Commitment ceremony:** committing (and Signing Day) plays out at a draped table with your finalists' caps. You look them over, maybe tease one, then pick up the cap and pull it on. A flip starts with the old school's cap on your head: you take it off, set it aside, then reach for the new one.
- **Fixes:** career QBs no longer get the 50/50 catch prompt (the receiver owns the catch). Position-battle reps are live again: the defense covers, rushes, pursues and tackles. **E** = dive, **V** = slide (QB) / give yourself up. Juke right is now → only; Q / ← still juke left.

## What's new in v45
- A real-proportioned football helmet (shell, jaw flaps, padding, wrap-around facemask, chin strap) everywhere the player appears; facemask and chin-strap colours in customization.
- Weight-room lifts happen in a strength facility styled for your level (high school, college, NFL) in gym apparel, with real lift animations and moving equipment; position drills stay on the practice field with throws, catches, kicks and footwork.
- Settings is its own section in Career Mode.
- The stadium crowd is now thousands of voices and claps instead of noise, and the menus have their own original soundtrack (Music volume in Settings).

## What's new in v44
- Settings → Graphics & performance: Ultra / High / Medium / Low / Classic 2D / Auto presets with a recommended pick for your device, plus advanced options (shadows, detailed players, stadium detail, crowd animation, effects, anti-aliasing, resolution, frame-rate cap, FPS counter). Saved separately for computers and phones.
- Franchise and league simulation about 30% faster with identical results.

## What's new in v43
- Realistic 3D player renders everywhere (profile, hub, decision scenes), even in Classic 2D mode.
- Full player customization (Profile → CUSTOMIZE PLAYER, or at creation): face sculpt and presets, skin tone, build, handedness, hair, facial hair, facemask, visor, sleeves, gloves, cleats, tattoos — on a live, rotatable 3D model. Saved in your career.
- Event-driven crowd (home and away sections, build-up, swells), a commentary booth with captions, and an audio mixer in Settings (master, crowd, commentary, effects, PA).
- Cinematic decision scenes.

## What's new in v18
- Reliable celebrations: scorers get up according to how they fell (back, stomach, side, sit, knee) before celebrating. There is a real Heisman pose, and a team celebration with teammates gathering in ring slots.
- Rule-book penalties: 41 fouls with NFL / NCAA / NFHS enforcement, realistic per-opportunity rates, and accept/decline decisions with a referee card.

## What's new in v17
- NFL rosters and ratings now come from Madden NFL 26 final ratings (1,967 players), shared by career, franchise, multiplayer and player search.
- The real 2026 CBC roster (105 players) supplies the HS depth chart; any CBC player can be started with his identity kept, and underclassmen play multiple HS seasons.
- Details: data_src/madden/REPORT.md

## What's new in v16
See **DEVELOPMENT_HANDOFF.md** for the full feature list, the partly done items, the test results and the next steps. Highlights:
- **Play as a real player** (title screen): search the CBC roster, real college rosters and NFL starters, then start his career at his level and on his team.
- **Offensive line** is now a playable career position (LT/LG/C/RG/RT). You block your assignment live: anchor, punch, pancake.
- **College + NFL multiplayer**: put any college team against any NFL team, with balancing options.
- **Team logos** in every mode: original marks in each team's real colors.
- **Depth charts** with WR1–WR5, RB1–RB3 and so on; your usage follows your spot.
- **Franchise:** a real 2027 draft at the start, a big board for the next three drafts, in-season scouting and a front-office card.
- **Teammate stats** come from the actual play-by-play of each game.
- **Your Team**: hire agents, managers, advisors, marketing and PR (NFL), or an NIL agent, tutor, trainer and media coach (college).

## What's new in v15
- **Start anywhere.** New careers can begin:
  - in **high school** (CBC senior year, as before);
  - as a **college freshman** at any school, on scholarship or as a walk-on. A school more than two star levels above you only takes you as a walk-on;
  - or in the **NFL**, at the combine and draft after three generated college seasons.
- **Team stats.** A new TEAM STATS tab in high school, college and the NFL shows passing, rushing, receiving, defense and kicking for you and your teammates. It covers every game, played or simmed, and has season and "with this team" career totals. The team box score is built from the final score and includes your own stats, so the numbers add up: your catches count toward your QB's completions, and so on.
- **Harder position battles.** Every battle week has a **competition period** you must play before the game:
  - QB: 7-on-7, complete 5 of 7
  - WR: contested catches, catch 5 of 6
  - HB: cuts and blitz pickup, win 8 of 10
  - DE: one-on-ones, win 7 of 9
  - LB: team period, fit 8 of 10
  - CB: press man, mirror 8 of 10
  - K: pressure kicks, make 5 of 6

  Your rival gets the same reps. Skipping the period hands him the week. You now need +14 on the battle meter, instead of +8, to start while the battle is open.
- **Harder climb.** True freshmen, walk-ons and late-round or undrafted NFL rookies start further back. At an SEC or Big Ten powerhouse, a non-redshirt freshman walk-on starts deep on the depth chart and has to win a 6-week scholarship battle first.
- **Franchise saves are separate.** Franchise mode has its own Load screen and slots (F1–F5). Road to Glory saves no longer show franchises. Older franchises saved in a career slot still load from Franchise → Load, and career saves can't overwrite them.

## What's new in v14
- **Online multiplayer that actually connects.** Games use the Firebase Realtime Database. A direct peer-to-peer link is tried first. If a school or home network blocks it, the game switches to a relay after about 6 seconds, so it still plays. **Both players must be signed in.** Host → share the 5-letter code → guest joins → kickoff.
- **Franchise Mode** (title screen → FRANCHISE). It has College Dynasty, NFL Franchise and Connected Universe modes. Covers:
  - recruiting with visits, NIL, the transfer portal and staff
  - full-league simulation, contracts, the salary cap, free agency, trades and the draft
  - player relationships and dialogue scenes, discipline, the media and the coaching carousel
  - awards, records and connected stats that follow a player from college to the NFL
  - every game can be played fully, on offense or defense only, as key moments, or simulated
- **Graphics/UI pass:**
  - Player bodies differ by position and weight, with real run and backpedal poses.
  - Uniforms have collars, sleeve stripes and side panels; players wear gloves, towels, visors and eye black.
  - Helmets have position-specific facemasks and stripes in the team's real colors.
  - Players and coaches have their own portraits, and the same face carries across every mode.
- **Real college data (Ourlads.com, Dec 10 2026):**
  - Full numbered rosters for BAMA, UGA, OSU, TEX, MICH, LSU, ORE and MIZ.
  - Two-deep depth charts for UTAH, ND, WAKE, MIA, TENN, IU, TTU, BYU, IOWA, USC, OU, PSU, CLEM, TAMU, FSU, FLA, MISS, AUB, WASH, ARIZ, UCLA, HOU and BSU.
  - Real head coaches and stadiums for those programs.
  - The final 2026 regular-season AP Top 25, with records, sets team strength and the "last season" line.
  - The four 2026 Heisman finalists are rated as the top players in the game.
  - Individual ratings are **estimates**, because no public source has them. They are based on starter status, class and the team's AP rank.
  - Other schools and NFL depth beyond the real starters are generated.
- **Branding:** real team colors, helmet shells, facemask colors, stripe patterns and pants in `js/brand.js`. Official logos and wordmarks are trademarks, so crests are faithful stand-ins rather than copies.
- **Update rosters between seasons:** edit the files in `data_src/` (`TEAM.txt` for full rosters, `dc/TEAM.txt` for depth charts, `poll_2026.txt`, `heisman_2026.txt`). Then run `python3 build_real.py` in that folder.
- Existing saves are untouched. Franchise saves use their own storage.

## Run it
1. Install Python 3 (already on most Macs/Linux).
2. In this folder run:
   - Mac/Linux: `python3 server.py` (or run `start_mac_linux.sh`)
   - Windows: double-click `start_windows.bat` (or `python server.py`)
3. Your browser opens at http://localhost:8000. Play with a keyboard (desktop/laptop).

You can also just open `index.html`, but then saves live only in that browser.

## Saving (between sessions)
- **Autosave** after every snap, every week, every story choice and on signing day. Quit mid-game and you resume at the same snap.
- With `server.py` running, saves are real files: `saves/auto.json`, `saves/1.json`, `saves/2.json`, `saves/3.json` (manual slots keep a `.bak` of the previous save). Writes are atomic, so a crash can't corrupt a save.
- A copy is always mirrored in browser storage; the newest copy wins on load.
- **Export / Import** a `.json` save from Save / Settings to back up or move computers.

## Controls
| Who | Key | Action |
|---|---|---|
| All | WASD · Shift · Esc | Move · sprint · pause |
| QB | Space · hold 1–5 then release · G · H + 1–5 · V | Snap · throw · throw away · hot route · audible |
| Ball carrier | ← / → · ↑ · R · Space · F · Z · hold X | Juke · truck · spin · hurdle · stiff arm · lateral · protect ball |
| Receiver | ↓ · B | Catch · call for the ball |
| Defense | ↑ · ↓ · ← / → · Space · R · Tab (1v1) | Hit stick · play the ball · rush moves · dive · strip · switch player |
| Kicker | A/D · Space ×3 | Aim · power → accuracy |
| Anywhere | M | Mute |
| Controller | Left stick · RT · A · B · X · Y · RB · LT · LB + A/B/X/Y/RB · Back · Start | Move · sprint · Space · R · F · B · Z (lateral) · X (protect) · receivers 1–5 · camera · pause |

## v9: difficulty, play calling, 1v1
- **Harder pass defense** scaled by difficulty (Heisman hardest): defenders break on the ball faster, contest at the catch point, and deep throws are less accurate. Receivers no longer block downfield while the ball is in the air (that was letting deep balls go uncovered).
- **Scouted plays:** deep shots lock after 2 calls per half, any pass after 4 per game, any run after 6 — unless it's 3rd/4th & 20+ or the last 2:00 of a half. Repeats also make the defense sit on that play. Hail Mary appears only when you need it.
- **Flip any play** (⇄ FLIP) and 15 new plays (Y-Cross, Snag, TE Seam, HB Texas, Shallow Cross, Sluggo, Out & Up, WR Tunnel Screen, PA Crossers, Hail Mary, Stretch, Trap, Pin & Pull, Speed Option, QB Counter).
- **Defense camera** pulls back and frames both you and the ball.
- **1V1:** host online (share a 5-letter code) or play in two tabs on one computer. Pick college or NFL teams (ranked by a weighted rating), call your own plays, control the QB (then whoever gets the ball), pick and switch defenders, kick your own kicks, punt with a meter, go for 2, onside, timeouts, injuries, penalties, halftime and overtime.

## What's simulated
Every play runs in a physics engine (yards/seconds): acceleration- and agility-limited movement, momentum-based collisions and tackles, blocking leverage and shedding, a 3D ball with gravity, drag and wind, arm-strength limits and accuracy cones, catch windows vs contested defenders, kick power/angle/wind with doinks off NFHS-width uprights, and fumbles that bounce like a football.

## Audio, clock & stamina
- Synthesized sound (no files): crowd that swells with the pulse, roars and groans, pads popping on blocks, tackles and sacks, whistles, throws, catches and kicks. On the road under a loud pulse you also get a heartbeat, a low stadium rumble, and glitchy scrambled play art in QB play-calling. **M** mutes.
- Live game clock: runs during plays and pre-snap when it's running; stops on incompletions, out of bounds, scores, turnovers and penalties, and on first downs (every first down in high school; only inside 2:00 of each half in college). 25-second play clock (delay of game for QBs). 3 timeouts per half; the AI uses them late.
- Game stamina (GAS on the scorebug): sprinting burns it for the whole game. It only recovers a little while your unit is on the sideline, at quarter breaks, and more at halftime. Low stamina slows you, makes throws less accurate and makes you easier to tackle and strip.

## Stadium Pulse
Home crowds get louder in rivalry games, the playoffs, on 3rd/4th down, after home-team big plays, and in close games late (loudest with under a minute left). On the road it makes passes less accurate (QB route art and receiver icons shake, icons flicker out when it's deafening), catches and ball security harder, the kick meter faster and wobblier, and can cause false starts. At home it rattles the opponent instead. The meter is on the scorebug and the play-call screen.

## v5: realism & presentation
- **Playbook:** 31 plays across 8 formations (Gun Trips/Doubles/Bunch/Empty, Pistol, Singleback, I-Form, Goal Line) — runs, passes, play-action, RPO, screens, draws, power with pulling guards, toss. Play-call screen has Recommended / Run / Pass / PA-RPO / Screens tabs; the AI coordinator calls situationally and avoids repeating itself.
- **Play art = what runs:** diagrams are drawn from the actual simulated play, so routes on the card match the field.
- **Defense:** Cover 0/1/2/3/4, Fire Zone (5-man), Spy, Prevent; nickel vs 3+ WRs; blitzers creep (⚠ tell on lower difficulties); DEs speed-rush the edge; pocket collapses the longer you hold it; everyone pursues a scrambling QB after a short read.
- **Ball in the air:** non-target receivers near the landing spot play the ball; others turn and block.
- **Weather:** clear, overcast, rain, snow, fog — affects speed, footing, catches, fumbles, throw accuracy and kick distance (sims too).
- **Look:** body size by position, jersey/TV numbers, helmets with stripes & facemasks, stances, home/road uniforms, press box, light towers and video board.
- **Presentation:** camera presets (Settings), auto instant replays on big plays, crowd pops/groans/boos/student-section chants, PA announcer + referee calls (browser speech, toggle in Settings), penalties (holding, DPI, roughing, grounding) with NFHS vs NCAA enforcement.
- **Story:** weekly position-coach meetings and story beats as illustrated cutscenes; news is press releases (recaps, offers, commits, signing, depth chart, awards, declaring).
- **Saves:** format v2 with automatic, non-destructive migration of older saves.


## v7: Accounts (required)
- Players sign in with **email + password** (Firebase Authentication, project `road2glory-95ada`). Careers save to the player's account in **Cloud Firestore** (`users/{uid}/saves/{slot}`), so they work on any computer.
- Security rules allow each signed-in player to read and write **only their own** documents. Everything else is locked.
- **Existing saves are never changed.** Saves from before accounts (browser storage or `./saves` files) are only read. After signing in, players are offered a copy into their account, and can also copy one at a time from *Load / Manage Saves*. The originals stay where they were.
- Autosave writes to the cloud at most once every 10 seconds, and immediately when the page is hidden or closed, to stay well inside Firestore's free daily quota.
- **How many accounts exist**: Firebase console → road2glory → Authentication → Users. The `users` collection in Firestore also has one document per account.
- The Firebase web SDK (v10.14.1) ships inside the game (`js/vendor/`), so nothing loads from a CDN. The web API key in `js/auth.js` is a public identifier by design. Access is enforced by the security rules.

## v6: Stage 3 (the NFL), NIL, tutorial and more
- **Interactive tutorial**: offered when you start a career (replay any time from Save / Settings). The coach walks you through each control on a practice field and waits until you actually do it.
- **New controls**: `B` calls for the ball before the throw (the QB comes your way more often and sometimes forces it), or calls for a lateral when you're the trailer. `Z` laterals or pitches to the teammate showing the green `Z ⟲` marker. AI ball carriers sometimes pitch to trailers too (often when the game is on the line). Laterals can be bobbled, picked off or land on the ground.
- **Look**: tight spirals with rolling laces (bad throws wobble, kicks tumble end over end), striped college/HS balls versus plain NFL balls, and player names on the jersey backs.
- **Decisions that change your player**: bulk up or lean out, learn new abilities (or unlock them in the ability tree with SP), technique overhauls, archetype switches. "Extra reps" choices and the weekly **Extra reps** button open an arcade drill for your position. Skipping film costs coach trust. Real public events include the All-American Bowl, conference media days, the Senior Bowl, the Rookie Premiere, Hard Knocks, Crucial Catch, Salute to Service and My Cause My Cleats.
- **College NIL & money**: pick sponsorship deals (local → regional → national as your brand grows), get a school revenue-share deal once you earn a role, and pay weekly living costs with ~25% set aside for taxes. Spend it on boosts, upgrades and life items, or invest it so it carries into the NFL. Money is tight as a freshman backup and opens up later.
- **Stage 3 — NFL**:
  - Combine drills as minigames (40, bench, vertical, broad, 3-cone, position drill), team interviews, then an animated draft night with the phone call and the podium announcement.
  - Rookie-scale contract, with a fifth-year option for first-rounders.
  - All 32 real teams and divisions. A 17-game, 18-week schedule built from the NFL scheduling formula (byes in weeks 5–14), with Thanksgiving, Thursday, Sunday and Monday night games and International Series games. Indoor stadiums play with the roof closed.
  - 7-team playoffs per conference and the Super Bowl. NFL Honors (Pro Bowl, All-Pro, MVP, OPOY/DPOY, ROY, Walter Payton Man of the Year).
  - Injuries, aging and regression by position, extensions, the franchise tag, free agency and releases. Endorsements and a shop with temporary boosts and permanent upgrades. Retirement, plus a Hall of Fame meter.
- **Money facts used**: 2026 salary cap $301.2M; 2026 rookie minimum $885K ($930K in 2027); No. 1 pick about $57.3M over 4 years; NFL touchbacks at the 35. Later seasons are **projected** (cap +5.5%/yr) and labelled that way in the game.
- **Rosters**: teams, divisions and uniforms are real. Your pro career starts around 2030, so today's real players won't be on those rosters, and teammates and opponents are generated.

## Uploading to GitHub Pages
Use the `RoadToGlory_v7_github` folder. Everything is at the top level (no subfolders), so drag every file into your repo, replace the old ones, and commit.

## Known limitations (honest)
- No control remapping. Menus are mouse / keyboard (a controller drives gameplay).
- Franchise live games have no replay review or challenges yet.
- 1v1 has no host migration: if the host's game closes, the match ends.
- Trades happen through free agency or a trade request, not mid-season.
- RPO is an approximation (pre-set give/keep read), no protection slides or pre-snap motion.
- Venue names/capacities aren't modeled — stadiums are generic by level.

## Draft & eligibility
After your 3rd college season you can declare. You'll see a projected round and pick range, your position rank in the class, and an estimated 4-year rookie deal, signing bonus and guaranteed share, plus how your stock might move if you return. You can return for a senior season and a 5th year (redshirt or a one-time 5-in-5 waiver).

Stage 3 continues from your saved Stage 1 career in the next builds.

## v13
- Stat-based awards (NFL + college) benchmarked to real seasons; award ceremony animation
- Harder YAC (defenders close fast unless you hold a long sprint), slower skill-point income, age-based development curve (peak near your position's prime)
- Top-3 list one week before signing day (or skip to walk on)
- All difficulties tougher; REPS drills tougher; A/D must alternate (same key or both = stumble)
- Skill upgrade button fixed
- 1v1 online: connection status, clearer errors, and automatic relay mode through Firestore when a direct connection is blocked

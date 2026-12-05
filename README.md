# Road to Glory: Gridiron — Stages 1 & 2 (High School + College)

A College Football 26–style Road to Glory career game that runs locally in your browser.
Stage 1: senior season at **Christian Brothers College HS (CBC Cadets)** → recruiting → Early Signing Day → graduation → freshman move-in.
Stage 2: college career — depth chart & coach trust, 12-game schedule, conference title game, 12-team CFP or bowls, AP poll, Heisman watch, awards, NIL, redshirt, transfer portal, and declaring for the NFL Draft (Stage 3 loads that save).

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

## Controls (keyboard mapping of the CFB 26 controller layout)
| Who | Key | Action |
|---|---|---|
| All | WASD / arrows · Shift · Esc | Move · Sprint · Pause |
| QB | Space · hold 1–5 then release · WASD on release · G · C · 5 (Read Option) | Snap · throw (tap = touch, hold = bullet) · lead the pass · throw away · slide · give to the RB |
| Ball carrier | Shift · Q/E · R · F · T · Space · C · hold X | Turbo sprint (drains stamina 2.6× faster) · juke · spin · stiff arm · truck · hurdle · dive · protect ball |
| Receiver (ball in air) | J · K · L | Aggressive · possession · RAC catch |
| Defense | A/D pre-snap · Q · E · Space · F · R · J/K · L | Shade · finesse rush · power rush · dive tackle · hit stick · strip · go for INT · swat |
| Kicker | A/D · Space ×3 | Aim · start meter → power → accuracy |
| QB pre-snap | V · hold H + 1–5 | Audible (cycles plays in the same formation) · hot route that receiver |
| Replay | Space/Esc · C · P · ←/→ · ↑/↓ | Skip · change angle · pause · scrub · speed |
| Anywhere | M | Mute |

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

## Known limitations (honest)
- Pseudo-3D sprites, not true 3D models; cameras look down the field (no sideline-rotated view).
- No control remapping yet; no 2-point conversions; overtime is simulated.
- RPO is an approximation (pre-set give/keep read), no protection slides or pre-snap motion.
- Venue names/capacities aren't modeled — stadiums are generic by level.

## Draft & eligibility
After your 3rd college season you can declare. You'll see a projected round and pick range, your position rank in the class, and an estimated 4-year rookie deal, signing bonus and guaranteed share, plus how your stock might move if you return. You can return for a senior season and a 5th year (redshirt or a one-time 5-in-5 waiver).

Stage 3 continues from your saved Stage 1 career in the next builds.

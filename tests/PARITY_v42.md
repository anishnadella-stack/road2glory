# Road to Glory v42 — mobile / desktop feature-parity report

How it was tested: `tests/browser/audit42.py` in headless Chromium **with device emulation** (touch events through the
DevTools protocol on phone / tablet sizes). **No physical-device testing** was possible in this environment.
Each check opens the screen, screenshots it when there is a finding, and checks in the page: controls covered at their
centre (overlaps and invisible overlays), controls cut off at the edge, sideways page scroll, touch targets under 30 px,
clipped button text, and (in gameplay) HUD elements overlapping each other or off screen. A career game was played with
touches at 6 phone / tablet sizes and with keys at 2 desktop sizes; every control context that came up (pre-snap call,
snap, QB drop-back, passing with receiver buttons, ball carrier moves, defense pursuit, dead ball, in-game panels,
pause menu, postgame) was audited.

## Fixed in v42
- PC: the objectives box covered the stamina bar → both now live in one HUD column (stacked); phones keep them apart.
- Phones / tablets: sub-tabs, segmented buttons, franchise tabs and table buttons (Manage, Offer, Scout, Recruit…),
  league filters, situational in-game buttons and the challenge prompt were under 30 px → all ≥ 34–38 px on touch.
- Throw-away button overlapped receiver 2 in the passing cluster → moved clear.
- Play banners wrapped off the bottom / over the HUD on short landscape phones → resized and repositioned.
- The 3D-renderer notice covered dialog buttons on short screens → hidden while a dialog is open, top edge on phones.
- Negative stat deltas were 640 px wide (CSS class collision) and stretched the trust history.
- Portrait phones: the rotate card covers the whole screen and takes every tap (checked at 5 portrait sizes).

## Results (final full run)
| Feature | Desktop | Mobile (phones + tablets) | Checks (screen × viewport) | Issues found before fixes |
|---|---|---|---|---|
| Main navigation | Pass | Pass | 65 |  |
| Career dashboard | Pass | Pass | 48 |  |
| Weekly agenda | Pass | Pass | 48 |  |
| Decisions | Pass | Pass | 24 |  |
| Player profile | Pass | Pass | 84 |  |
| Team / season / career screens | Pass | Pass | 348 |  |
| Gameplay controls | Pass | Pass | 48 |  |
| Gameplay HUD | Pass | Pass* | 17 | stamina bar under the objectives box (PC); objectives over a situational button and play banner over the HUD on 568×320 |
| Menus and overlays | Pass | Pass | 56 |  |
| Save/load | Pass | Pass | 72 |  |
| Postgame & weekly summary | Pass | Pass | 32 |  |
| Franchise mode | Pass | Pass | 312 |  |
| 1v1 / quick play menus | Pass | Pass | 24 |  |

Remaining issues: none.

\* The full run's last finding (play banner over the stamina / objectives at 568×320) was fixed afterwards and re-verified with full runs at 568×320 and 667×375 (both PASS).

Viewports: 320x568, 375x667, 390x844, 393x852, 430x932, 568x320, 667x375, 768x1024, 820x1180, 844x390, 852x393, 932x430, 1024x768, 1180x820, 1366x768, 1440x900, 1920x1080
Page errors: none


## Not covered here
- Physical iOS Safari / Android Chrome devices (address-bar resizing and the virtual keyboard were not exercised).
- Live 1v1 between two devices is covered by the existing two-client tests (mp-1v1, mp-sync, mp-challenge), not by this audit.

# Hand-off: time bar to 0.25.0, healer feedback, audit (25 Nov 2026)

From the forked session (worktrees `relaxed-davinci-33586f`, then `vigilant-nobel-17e1a6`) to the top-level chat.

## Where things stand

| What | State |
|---|---|
| `projectArthas` branch | `a88be1b`, version **0.25.0**, add-on **0.7.2**, pushed to GitHub (`origin/projectArthas`, fast-forward from `6e4db66`). `main` untouched, as ruled |
| `dot-oribital/healer-feedback` | same commit `a88be1b`, local only |
| Installer | `projectArthas\dist\projectArthas-setup-0.25.0.exe` (28.3 MB), built 25 Nov 15:44, exit 0, bundles add-on 0.7.2 from the source folder. Not run yet. `dist` is not in git |
| Tests | 572 pass with PyQt6 and without (69 skip without it) |
| Uncommitted | nothing, except this file |

Other installers built in this stretch: 0.22.0, 0.23.0, 0.23.0-a (the top-level session's merge), 0.24.0 (Trade, built by the other workstream).

## What was built, in order

### 0.22.0 and 0.23.0: Release B, where your time goes
- Add-on `Life.lua` counts each day's time by state (quest, hunt, dungeon, raid, pvp, skirmish, taxi, craft, gather, trade, town, roam, away), the level at each level-up, and the main hand (`weapons`). Any fight with an enemy player is PvP; any profession action is Professions.
- `live/days.py` turns the days into shares and a Player Type (bars: quest .35, hunt .30, dungeon .30, raid .25, pvp .25, professions .20, trade .15, travel .35, town .35; else Adventurer). PvP floor from saved PvP fights outside instances.
- `live/worth.py` measures what 1 attack power and 1 spell power add, with the weapon held for the whole fight.
- Profile page section `ui/timepart.py` (Where your time goes), mock-up approved first.

### 0.23.0-a fixes found in the first in-game test
- Add-on 0.6.1 (`2e75971`): only casts you send (`UNIT_SPELLCAST_SENT`) count, because a hidden spell fires every second in towns; an open profession window no longer beats the auction house; small steps count as moving. The test session matched the logs to the second, after taking out a 61 s PC clock jump at 10:57.
- `234c95e`: dungeon or open world comes from the enemies' own map id in their GUIDs, not the zone line. 157 Kalimdor fights had been labelled dungeons and 51 Dalaran/Deadmines fights open world. A replay corrected 213 fights.

### 0.24.0: Trade (other workstream, merged in)
Trade on the Profile page and add-on 0.7.0 counting the auction house. Not built in this fork; merged at `0d880ca`, conflicts only in the `.toc` (resolved to 0.7.1).

### Tester feedback (a healer), plan approved, built as 0.25.0
Plan file: `C:\Users\jkncg\.claude\plans\some-test-user-feedback-graceful-lamport-of-aedc25f9-1b66-46d8-9fb2-4cdd00fbff81.md`. Mock-up: `docs/design/mockups/feedback.html` (approved).

Measuring errors found first and fixed:
- **Instant and channelled heals** (Holy Shock, Penance) were "passive", so they never answered a dip. Now a heal counts when it healed another group member and the spell was cast at a friend or at no target at least once (Vampiric Embrace stays passive). Image 2's healer: Response 13 → 47, 3rd → 2nd place (you 2nd → 3rd).
- **Live fights glued together**: the 5:02 fight in image 1 was four fights. A fight closed on the wall clock with every enemy dead no longer reopens. Reproduced with simulated late log batches; fixed.
- **Lost swings** now excuse moving, stuns, and stretches of 10 s or more with nobody fighting.
- **0% mana** gets the low-mana penalty.
- **Quiet outside dungeons**: app setting "Only in dungeons and raids" for the card; add-on option for its chat lines. Fights are still saved.
- **Rules number** (`scoring/score.py RULES`) on run rows: older scores are kept but not averaged with new ones.

0.24.0 features (in 0.25.0):
- **Time in combat** under the Group and Debrief headers (info only, no points), with your range over your last 5 runs of the same kind.
- **Class and level** beside names on the Group page. Level comes from the add-on's roster line (6th field, `UnitLevel`).
- **What you pressed** on the Fight page: per spell, spell ID, key/click/unknown, with honest empty states (arrives after /reload, not recorded here, older than kept, not recorded). Finds the fight's own recording, not just the open one.
- **A healer's timeline**: seconds to answer each dip, slowest first, and quiet moments unjudged, instead of idle time.

### Review and audit (ponytail-review, ponytail-audit, humanizer; Fable 5.2 verified)
Fixed 1 to 12 (`092d51a`, `3dcdf8a`):
1. An error inside a Qt handler no longer closes the app: `log_errors` writes `errors.log` (works without a console, repeats logged once).
2. Add-on trims open-world runs first, never the open one or a hand-started one.
3. Falling, lava and drowning damage parsed (6,408 real lines now read).
4. The Fights list keeps the fight you're reading when a new one arrives.
5. Only your own DoT ending ends yours (Upkeep).
6. A line cut short by a crash is mended on load.
7. One copy of the app at a time (`QLockFile`); one fight per id on load.
8. Small files written atomically (`store.write_file`).
9. A hand-started recording survives `/reload` (`run.manual`).
10. Stopping an outdoor recording by hand sticks (until a continent change or a dungeon).
11. No hybrid bonus for a healer alone.
12. A window test for the fight-to-recording lookup.

## Tests added this stretch (all pass)
- `test_days.py`: time shares, Player Type, PvP floor, trade.
- `test_worth.py`: attack power per day, weapon held.
- `test_live.py`: fights not glued after a wall close; swings not lost in a 10 s lull; the enemies' map decides dungeon or world; one fight per id and a cut line mended.
- `test_model.py`: instant and channelled heals answer dips; procs and damage spells don't; 0% mana; another player's DoT; no hybrid bonus alone.
- `test_overlay_view.py`: which fights get a card.
- `test_profile.py`: rules number kept and not graded; run rows with time in combat; your range by kind.
- `test_group_view.py`: class and level words and hover.
- `test_core.py`: level from the roster line; falling and lava lines.
- `test_debrief.py`: time in combat span and figures.
- `test_fight_view.py`: what you pressed (macros, items, key/click); why no presses; the list keeps your pick.
- `test_timeline_view.py`: a healer's answers; the healer timeline tab.
- `test_shell.py`: errors logged and one copy; a fight finds its own recording; updated R7 and reload tests.

How to run: `python -B -m unittest discover -s tests`; with PyQt6 set `PYTHONPATH` to the PyQt folder in scratchpad `346d74d9e052217f\...\pyqt`, `QT_QPA_PLATFORM=offscreen`, `QT_QPA_FONTDIR=C:\Windows\Fonts`. An exception in a Qt slot used to end the run with exit 127 and no output; the app now logs it, tests still catch it.

## Follow-up work

**For the user, in game (nothing below was tried in game):**
1. Install 0.25.0, restart the game fully, press **Add fights from my old combat logs** once.
2. Add-on 0.6.1 to 0.7.2: the auction house with a profession window open; a group member's level appearing; `/dscore start` then `/reload` keeps recording; stopping outdoors stays stopped; the "only in dungeons and raids" chat option.
3. Time bar: a death, a duel or PvP fight, skinning or fishing, a dungeon, a day rollover, 5 hours of play to see the bar and type.
4. A run where you heal, to see the healer timeline for real; the press list on a fight from a run that isn't open.

**Next build work (planned, not started):**
- **0.26.0, the rest of the feedback plan:** a saves bonus for non-healers (+1 under 35%, +0.5 under 60%, at most +5, the larger of it and Patch Kit), healing on members under 60% counted in the Damage share, healers exempt from Pacing's "late" rule, a healer judged as a healer on the Fights page, DPS weights Activity 15 → 10 and Damage 20 → 25, raise `RULES`. The card line needs a mock-up first.

**Audit findings left (nice to have):** long open-world runs analyse slowly (per-fight work repeats run-wide work); opened analyses stay in memory; the old log's tail is dropped when the game starts a new log; enemy players' pet names saved; a press on an empty slot shifts its fields; the Logs folder is listed again per run after each click; `report N` with a bad number; a clean-up pass (`_is_group` twice, dead `png_path`, `TITLE_FONT`, `ns.RefreshButton`, test-stub `getattr`s in `_show_fight`). From Fable's last review: replay from the command line is outside the one-copy lock (the guide says to close the app first); a hand stop outdoors persists across logins; updating the fight you read draws it three times.

**Older leftovers (not asked for yet):** probe faults (mail mix-up, `GetRealZoneText` argument), the overlay's "Stays for" slider greying, `docs/PROBE.md`, `.impeccable/design.json` refresh (DESIGN.md is newer), verdict wording; design hook findings in older mock-ups left as approved.

## Standing rulings to keep
Never merge projectArthas into main, nor suggest it. Merge, push and build only when the user says. Every build bumps the version (middle number for medium or large, -a/-b for small) and bundles the add-on. Mock-up approved before a page is built. Never invent a number; honest empty states. No chat recorded, no player names saved beyond the roster. Saved 15-day slices never rewritten. Plain words, no dashes in new prose.

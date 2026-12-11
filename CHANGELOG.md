# Change log

Every build of projectArthas pushed to GitHub, newest first. A version like 0.25.0 is a big update. A
letter after it (0.25.0-a, then -b) is a small update on top of it, usually fixes. The add-on's version is
given wherever a build changed it. When it changes, close the game completely and start it again, since
`/reload` doesn't load new add-on files.

Upgrade notes are in the [README](README.md#upgrading-from-an-older-version).

## 0.26.0 (2026-11-26), add-on 0.8.1

- The Upgrade Finder. At the auction house, Find upgrades (or `/dscore upgrades`) browses each gear slot near
  your level, keeps what you can use and afford, and reads the stats and tooltip of up to 40 candidates.
- List (or `/dscore upgrades list`) ranks the scan in the game by gain per gold. Click a row to search the
  auction house for it. Nothing is bought for you.
- The Profile page has an Upgrades drawer that ranks the same scan using what your own fights measured. For
  a melee damage dealer, attack power counts as measured damage per second. Every other stat uses standard
  weights for your role, and the two are never added together.
- Each item is compared with what you wear in its slot. Rings and trinkets are compared with the weaker of
  your two, and a two-hander with your main hand and off hand together.
- Filters on the most gold to spend (half of what you carried, to start) and the most over its usual price
  (2 times, to start). The usual price comes from your own scans after 3 days, then from the web.
- Prices from the web (wowauctions.net and the Undermine Exchange API) are off by default. Turn them on in
  Settings with your realm and faction.
- `/dscore probe` also tests browsing one slot and searching one listing at the auction house.
- Setup now clears the old add-on folder before copying the new one, so files the add-on no longer uses
  don't stay behind.

## 0.25.0-a (2026-11-25)

- A boss fight whose encounter starts just before the first hit is saved as Boss, not Dungeon.

## 0.25.0 (2026-11-25), add-on 0.7.2

This build came from healer feedback and a full audit.

- Instant and channelled heals count as yours, so healer runs are scored again.
- Live fights end where the combat log ends them. A chat option keeps the add-on's lines to dungeons and
  raids.
- Time in combat for each run, beside your range over your last five runs of the same kind.
- Class and level beside every name.
- A fight's page shows what you pressed. When it can't, it says why.
- A healer's timeline shows how quickly each dip in health was answered.
- Lost swings are excused while you move, while you are stunned, and through stretches of 10 seconds or
  more when nobody is fighting.
- Vampiric Embrace counts as passive. Old run scores are kept, but they aren't mixed with the new ones.
- Errors go to `errors.log` and the app carries on instead of closing. Only one copy of the app runs at a
  time.
- Falling damage is read. The fight list keeps your pick. Only your own damage over time ends a fight you
  started. A hybrid bonus never counts on its own.
- Small files are saved safely, and a cut-off last line in History is mended.
- Add-on 0.7.2 keeps dungeon runs and runs you started by hand, outdoors too.

## 0.24.0 (2026-11-25), add-on 0.7.0

- Trade, under Where your time goes on the Profile page: time with the auction house open, items sold in
  your sale mails, profit or loss, and profit per hour.
- Add-on 0.7.0 counts the auction house: the seconds it is open, money spent while it is open, and money
  from auction mails (sales and refunded bids). No item, buyer or price is saved.

## 0.23.0-a (2026-11-25), add-on 0.6.1

- Only casts you send count. An open profession window no longer counts as auction time, and small steps
  count as moving.
- Dungeon or open world is decided by the enemies' own map, not the zone name. Kalimdor is not a dungeon,
  and the Deadmines is.

## 0.23.0 (2026-11-25)

- Where your time goes on the Profile page: hunting, questing, dungeons, raids, PvP, professions, the
  auction house and mail, travelling and in town. The share furthest over its usual level names your Player
  Type (Huntmaster, Delver, Merchant Prince and others). It needs 5 hours of play, and time away isn't
  counted.

## 0.22.0 (2026-11-25), add-on 0.6.0

- The add-on records your time per day for Where your time goes, and the main hand you hold.
- Attack power and spell power are measured from your own hits, with the weapon you held.
- How your swings land, and your stats, are saved for each 15-day block.
- Any fight with an enemy player counts as PvP, and any profession action counts as Professions.
- A gear reading that doesn't add up is refused.

## 0.21.0-b (2026-11-24), add-on 0.5.2

- Gear is shown with the game's own tooltip lines, word for word. A rating had been shown as a percent
  ("+5 Hit" for 0.5%) and some bonuses appeared twice.
- Worn gear and stats are kept or replaced together, and a partial set of gear is never totalled as all of it.

## 0.21.0-a (2026-11-24), add-on 0.5.1

- A stat's bar splits into your own base, your gear, and buffs and enchants. Before, base stats and buffs
  were mixed under "Everything else".

## 0.21.0 (2026-11-24), add-on 0.5.0

- The Character sheet drawer on the Profile page: your gear in its rarity's colour, your stats and your
  talents, from the add-on's snapshot.
- In All traits, every percent says what it is out of, tiers are named, and hovers close with their row.

## 0.20.0 (2026-11-24)

- All traits says what each number counts and where its bar begins and ends. Hover for how it is worked
  out and where each tier begins.
- Five scores that misled are fixed. Main damage abilities, Groupmates out-damaged and Wins under 10% health
  are measured again, Deaths and lowest health shows both of its figures, and Help for the group is named
  after the part that scores.

## 0.19.0-a (2026-11-24)

- Benefactor is split in two. Benefactor counts the strangers you helped, and Lifegiver counts your revives.
- The version is in the window's title.
- The guides describe the current pages, the installer steps and Pacing.

## 0.19.0 (2026-11-24), add-on 0.4.0

- Benefactor: revives, and the buffs, heals and dispels you cast on strangers, counted in and out of fights
  from the combat log without names (`help.jsonl`). It comes with two titles and two deeds.
- `/dscore probe` notes which game calls this client has, for the releases that followed.

## 0.18.0 (2026-11-23)

The Profile page's second pass, about how your character plays.

- Traits, titles, deeds and a crest. A rare trait can make a named title, such as "the Lone Storm".
- How you fight, with the All traits and Hands drawers.
- The plate names what cost you the most damage, your close calls and your overheal. Your input shows only
  when it is badly wrong, and the plate is hidden when your possible damage is unknown or under 90%.
- A defensive pressed at your lowest moment counts as answering it. Forbearance rules out the shields, and
  one that stops your attacks counts only when you died.
- Pets and guardians don't count as other players, and buffs stay on through Feign Death.

## 0.17.0 (2026-11-23)

- The app is now called projectArthas, with a new eye icon. The installer is
  `projectArthas-setup-<version>.exe`, and upgrading removes the old dips score shortcuts.
- The add-on's folder, its saved files and `%APPDATA%\dips-score` keep their old names, so nothing saved
  is lost.

## 0.16.0-a (2026-11-23)

- A replay keeps your spec and gear, sorts by time, and writes once.
- 15-day blocks wait for fights that have a difficulty, can be saved from any page, and aren't saved
  without the game folder.
- Saves are atomic. Riposte and Counterattack are in the guide.

## 0.16.0 (2026-11-23)

- The Profile page: your last 15 days against the 15 before, with your role share, a label, what is worth
  changing, your signature spells and your hands. Earlier 15-day blocks are saved as they finish.
- Melee and ranged auto attacks are read in full: glancing and crushing blows, blocks, each kind of miss,
  off-hand misses, extra attacks and ranged shots.
- Swinging with no ability is not idle time. Abilities on your next swing fill that swing, and Auto Shot and
  wands count lost and clipped shots.
- Call-outs count real chances. A spell you could only use on some targets, under 20% health or after a
  dodge, block or parry is excused while there was no chance to use it.
- The add-on records enemy creature types (`Types.lua`).
- A run's key is worked out once, so new arrivals no longer stall the window. Habits has no fight list.

## 0.15.0 (2026-11-23)

- Runs load in the background with a loading page. Analysed runs are kept in `cache\analysis` and read back
  when nothing has changed, and the rest warm up after the app starts.
- The installer also puts the add-on into the game's AddOns folder.
- The delete confirmation defaults to No.

## 0.14.0-a (2026-11-22)

- Delete a run (with its fights) or a fight from the rail, with right-click or Del. Deleted items are kept in
  `removed.json`.

## 0.14.0 (2026-11-22)

- A Raids section in the rail beside Dungeons.
- Share copies the page you are on, whole, to the clipboard and saves it as a PNG (Ctrl+Shift+C).
- Rename a run or a fight with right-click or F2. The name shows on its row and beside its title.
- Ordinals are right past 10th.

## 0.13.0-a (2026-11-21)

- A PvP fight is named after the enemy player, ahead of the mobs and any boss.

## 0.13.0 (2026-11-20)

- Pacing, a new scoring category for all roles: the share of pulls you went into safely (50% health, and 30%
  mana if you use it) and on time (a first press within 3 seconds).
- Click a pull's bubble to open its row in All pulls. Clicking it again readies the timeline.
- Habits shows its habits as Fix, Build and Keep cards.
- On the Fights page, The pull and Danger move to the right column.
- The game writing its log no longer makes saved runs look new.

## 0.12.0-a (2026-11-20)

- A healer's Spells tab leads with the healing.
- Spells counts damage on enemies only, as Group does.
- A change to the scoring weights redraws Group and Timeline too.

## 0.12.0 (2026-11-20)

Every page redesigned to match the Debrief.

- Pulls: the pull to fix, the run pull by pull with your mana under it, and an All pulls drawer.
- Spells: damage by ability, the ability to fix, and refusals.
- Group: your placing, what would move you up, the podium, player cards with maps, and awards.
- Fights: how much of your possible damage you did, the biggest gap, and where the damage went.
- Habits: your trend over time, and the habit to fix.
- Timeline: a fight picker, a verdict on idle time, and a readable crosshair.
- A dungeon's page has History, Bosses (the weakest boss on the route) and Records.
- The after-fight card is redrawn in the new look.

## 0.11.0-a (2026-11-19)

- Contrast fixes for the day themes on hover, the overlay, tooltips and the fight list.
- Debrief wording when you look at another player's card.

## 0.11.0 (2026-11-19), add-on 0.3.0

The first build with an installer.

- A scorecard for each role: tank (with Pickups), damage (Damage and Interrupts) and healer, plus Activity,
  Resource, Cooldowns, Upkeep and Positioning (shown, not scored).
- Advanced combat logging is turned on, and what can't be seen isn't scored. A fight where you did no damage
  isn't judged.
- The add-on stands alone and turns on the combat log at login. It saves a character snapshot of your level,
  spells, gear and talents.
- The after-fight card about 2 seconds after the kill, with every missed cooldown and a one-sentence verdict.
- The Habits page: what you keep doing right or wrong over your last 40 fights.
- The redesigned Debrief, with your score, the one fix to make, where the points went and a grid of fights.
- The Timeless and Classical themes, in day and night, following Windows.
- Settings for the game and log folders, a first-run tutorial, and an overlay you can keep up or drag
  anywhere.

## 0.1.0 (2026-11-17)

- The first version: scoring after combat, a Fights history and the after-fight overlay. Versions 0.2 to
  0.10 were never built.

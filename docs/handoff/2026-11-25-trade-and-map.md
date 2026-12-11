# Hand-off: add-on counting fix, dungeon map fix, Trade (Release C)

From the fork in worktree `relaxed-davinci-33586f`, branch `dot-oribital/trade`, to the top-level chat.
Written 25 Nov 2026.

## Where things stand

- Branch `dot-oribital/trade` is at `b123ff8`. The working tree is clean.
- All of this work is in `projectArthas`. The healer-feedback session then merged it as `0d880ca` (add-on 0.7.1) and built
  0.25.0 on top (`a88be1b`, add-on 0.7.2). Its notes say 0.25.0 was pushed. Nothing from this fork needs merging again.
- Installers built here, in `projectArthas\dist\`:
  - `projectArthas-setup-0.23.0-a.exe` (28,317,573 bytes): the counting fix and the map fix.
  - `projectArthas-setup-0.24.0.exe` (28,328,873 bytes, add-on 0.7.0): Trade. 0.25.0 replaces it.
- Neither installer was run here, and Trade's counting has not been tried in game.

## Work done, in order

### 1. In-game test of the time bar, and the add-on 0.6.1 counting fix (`2e75971`)

The user played a session (mailbox, auction house, a flight, a profession, a main-hand swap, beast kills) and saved with `/reload`.
I checked the saved counts against the combat logs:

- Total time, taxi 305 s, hunt 660 s and gather 40 s (mining) all matched.
- Away was 37 s too long because small steps weren't counted as moving. Fix: PLAYER_STARTED_MOVING now counts as being active.
- Craft was about 5 minutes too long. Spells 1303872 and 1282503 fire UNIT_SPELLCAST_SUCCEEDED every second in towns with no
  SENT, and an open profession window kept counting. Fix: a cast counts only from UNIT_SPELLCAST_SENT, and SUCCEEDED only drives
  `Work()`.
- The weapon record showed the swap off and on twice. Gear was consistent.
- A 54 s over-count in the totals came from the PC clock jumping back 61 s at 10:57. The counting was right.

### 2. Dungeon or open world by the enemies' map (`234c95e`)

Kalimdor fights were labelled as dungeons. The zone line's first field is a map id, and the game doesn't write a new zone line
when an entrance cave has the dungeon's name. Fable reviewed this read-only and recommended reading the map from the creatures'
GUIDs.

- `live/tracker.py`: `MAP = re.compile(r"(?:Creature|Vehicle)-\d+-\d+-(\d+)-")` and `WORLD_MAPS = {0, 1}`. In `_close`, the most
  common map among the foes' GUIDs wins; with none, the zone line stays. A world map sets `instance = difficulty = 0`.
- Measured on a copy of the real data: 213 fights were relabelled, World went from 77.9% to 81.2% and Dungeon from 17.8% to
  14.5%. The title didn't change.
- There's no migration for older fights. The user should press **Add fights from my old combat logs** once, before 2 December.
- Built as 0.23.0-a (`4be487e`).

### 3. Release C, Trade: mock-up (`6195cfb`, `9a6f0f3`, `fc2a63a`)

- `docs/design/mockups/profile.html#trade` has five states: Ahead, Behind, Even, Not readable and Nothing yet.
- `/impeccable` did one polish pass against DESIGN.md, the time bar, the Character sheet, All traits and How you fight. Fable
  reviewed it.
- Colour was then added to match the other tabs: time in `gold`, items in `m-cast`, profit in `role-heal` or `role-dmg`.
- The impeccable "cramped padding" warning on the ruled rows is a false positive for the hairline-row pattern. It was left in
  place, not suppressed.

### 4. Release C, Trade: built as 0.24.0 (`44680bc`), then fixed after Fable's review (`b123ff8`)

**Add-on 0.7.0, `Life.lua`**

- New columns, added at the end of COLS: `auction, spent, mailin, sales, sold, unread, blind`.
- `auction`: seconds the auction house is open while you're not away. AUCTION_HOUSE_SHOW and AUCTION_HOUSE_CLOSED set
  `auctionOpen`; checking for the open frame is the fallback.
- `spent`: drops in your money while the auction house is open.
- `Taking(i)` is a post-hook on TakeInboxMoney and AutoLootMailItem. It reads the mail's money and invoice (type and item count),
  then decides whether it was auction mail:
  - a sale: a "seller" invoice, or the "sold" subject;
  - a refund: the outbid or removed subjects, or any invoice.
- Each auction mail goes into a `taken` queue. `Money()` on PLAYER_MONEY matches a rise to one queued mail, or to the sum of the
  oldest few (money that arrives together). Mail older than 30 s drops out of the queue.
- `blind` counts mail whose money couldn't be read. It is also set when the mail window is open but the hook wasn't installed.
- `Says()` turns the game's format strings into Lua patterns.

**App**

- `live/days.py`: `TRADE` columns and `trade(time, lo, hi)`. It returns None with no auction time, money from mail or spending.
- `trade_view.py` (new) has four states:
  - not readable: "Your sale mails can't be read, so only your time is known.", with dashes and no sums;
  - ahead or behind;
  - "You bought and sold nothing.";
  - came out even.
- What the drawer shows:
  - exactly three figures: auction time, items sold ("or more" when a mail didn't say, a dash when none did), and profit or loss;
  - profit per hour, only from 10 minutes on and only when it doesn't round to 0;
  - the sums "Auction mails" and "Spent there";
  - the note that things you bought and kept count as spent.
- `coin()` drops leading zero units, keeps inner zeros and puts commas in the gold.
- `ui/tradepart.py` (new): `TradeSection`. It has two columns from 700 px and a rule on every row. Its accessible name holds
  everything the drawer says.
- `ui/profileview.py`: the Trade drawer sits after the time bar and before All traits.
- `time_view.py`: a share under 1% now says "under 1%", not "0%".
- Docs: GUIDE.md (counting and wording), DESIGN.md "### Trade", the plan marked built, `pyproject.toml` 0.24.0.

**Fable's review findings, fixed in `b123ff8`**

- Mail that can't be read now says so.
- Refunds that come in while away, or after a cancelled auction, are counted.
- Money that arrives together is matched.
- Every row has a rule.

## Tests

- Run the suite with `python -m unittest discover -s tests`, both without PyQt6 (66 skipped) and with it. The PyQt copy is in the
  scratchpad: set `PYTHONPATH=<scratchpad>\pyqt`, `QT_QPA_PLATFORM=offscreen` and `QT_QPA_FONTDIR=C:\Windows\Fonts`.
- At `b123ff8`, 552 tests passed both ways.
- Tests added:
  - `test_days.py`: `test_trade`, `test_sale_mails_that_say_little`, `test_coin`. The columns test now checks that TRADE sits at
    the end.
  - `test_shell.py`: `test_trade`. The time-bar test now expects the time bar, then the Trade fold.
  - `test_live.py`: `test_the_enemies_say_where`. `test_summary_saves_difficulty` now uses a map-409 enemy.
- Tests fixed along the way:
  - a boss test passed nothing, because ENCOUNTER_START came before the fight opened;
  - a wrong "since" fixture;
  - a wrong 123,451g sum;
  - exactly 0.5% printing "0%".
- Known oddity: the Character sheet test fails when run alone and passes in the full suite. It already did that before Trade.
- There is no Lua interpreter on this PC. The add-on's Lua was checked by reading it and by Fable's review, never by running it.
- Captures: Edge shots of the mock-up (`tr-*.png`, from `mock4.py` and `shots4.ps1`) and offscreen shots of the built drawer
  (`tp9-*.png`, from `cap9.py`), all in this fork's scratchpad.

## Follow-up work

**For the user, in game, with the latest installer (0.25.0)**

1. Close the app and the game, install, then restart the game fully so the new add-on loads. Its new columns need a restart.
2. Press **Add fights from my old combat logs** once, before 2 December, so older fights get the map fix.
3. Test Trade:
   1. Sell something.
   2. Collect the sale mail.
   3. Buy something.
   4. `/reload`.
   5. Compare the drawer's time, items and profit with what you saw.
   6. Also open the auction house with a profession window still open for a couple of minutes.
4. If a sale doesn't show up, first check whether this client takes mail money through TakeInboxMoney and AutoLootMailItem, the two
   functions the add-on hooks. Trade was built without probing a real seller mail. The "not readable" state keeps it honest if
   mail can't be read.
5. Still untested in game: death, a duel or PvP, skinning, fishing, a dungeon, and midnight rollover.

**Code leftovers nobody has asked for yet**

- Probe faults, and `docs/PROBE.md`.
- The overlay's "Stays for" slider doesn't grey out when it should.
- Refresh `.impeccable/design.json`.
- The verdict wording.
- The Character sheet test that fails when run alone.

## Rulings that applied to this work

- The Profile is how the character plays, not their input.
- Never invent a number; empty states say so honestly.
- Gear is always accurate.
- No chat or player names are saved.
- Saved 15-day slices are never rewritten.
- A mock-up is approved before a page is built.
- Gold stays off the crest, the titles and Share.
- Trade shows only its three figures, with no listed or cancelled counts and no item list.
- Every installer build bumps the version and bundles the add-on.
- Merge, push and build only when the user says.
- Never suggest merging projectArthas into main.

# In-game tests (app 0.25.0, add-on 0.7.2)

Tick a box when it is checked against the logs. Write what went wrong under any item that fails.

## Done
- [x] PvP fight in the open world saved as PvP (Guillermo Torres, 25 Nov 16:43)
- [x] Your death saved as "you died", and in the add-on's record (25 Nov 16:44:55)
- [x] Open-world PvP time counted (740 s on 25 Nov)
- [x] One sale mail counted (1 item, 25s 72c)
- [x] Add-on 0.7.2 installed in the game folder

## First
- [x] Press **Add fights from my old combat logs** once, before 2 December
- [x] Confirm the app is 0.25.0 (window title)

## Trade
- [x] Sell an item, collect the sale mail, buy something, `/reload`
- [ ] The Trade drawer's auction time, items sold and profit match what you saw
  - Saved today: 13 min 31 s at the auction house, 8 sale mails, 33 items sold, 8g 97s 80c from mail, 10g 2s 54c spent. Check the drawer shows these and that they match what you saw.
- [x] Auction house open with a profession window open for 2 minutes: only auction time counts

## A dungeon
- [x] Fights labelled Dungeon, not World (Razorfen Downs, 25 Nov: 36 Dungeon fights, none World)
  - Fault: Amnennar the Coldbringer is saved as Dungeon, not Boss. The game started the encounter half a second before the fight opened (21:32:53.6 vs 21:32:54.1). The other three bosses opened first and were saved as Boss.
- [x] Time bar counts dungeon time (48 min 13 s counted; you were inside for about 48 min 51 s)
- [ ] Group page shows each member's level
  - The add-on saved them: Bully Markets 41, Etzio Jinxweaver 36, Larky Nix 39, Chaw Longtotem 44. Check the Group page for that run.
- [x] A second PvP death saved as "you died" (Aurelia Varrus, The Barrens, 25 Nov 20:23)
- [x] A PvP kill saved as "killed" (Cosz Noradra, Tirisfal Glades, 25 Nov 19:24)

## Healing
- [ ] A run where you heal: the healer's timeline shows your answers to dips
- [ ] Instant heals count as answering a dip

## Recording controls
- [ ] `/dscore start` outdoors, then `/reload`: still recording
- [ ] Stop a recording outdoors by hand: stays stopped
- [ ] "Only in dungeons and raids": no after-fight card outside them (app setting)
- [ ] "Only in dungeons and raids": no chat lines outside them (add-on option)

## Time bar
- [ ] Skinning counted as Professions
- [ ] Fishing counted as Professions
- [ ] A duel counted as PvP
- [ ] Play past midnight: the new day starts cleanly
- [x] Smelting and cooking counted as Professions (19 min counted, 33 smelts)
- [ ] After about 5 hours of play, the Player Type looks right
  - 7 h 31 min counted on 25 Nov, not counting time away. Questing is 38% of it, the largest share, so the page should show the Questing type.

## Small
- [ ] "What you pressed" on a fight from a recording that isn't the open one

# projectArthas: complete overview

projectArthas grades how you play World of Warcraft on the Forever client, down to the presses the game
refused, and names what to fix first. This page covers app version 0.25.0 and add-on version 0.7.2. The
[reference guide](GUIDE.md) has every threshold and formula, and [First run](FIRST-RUN.md) walks you to your
first scorecard.

## Seven reasons to try it

- Every dungeon run gets a grade from S to F for your role, and the fix worth the most points is named at
  the top.
- It records your hands as well as your damage: each press, key or click, refusals with the game's reason,
  and casts you walked out of. None of your key presses or clicks reach the combat log.
- About 2 seconds after a fight, a card over your game says how much of your possible damage you did and
  what cost you most.
- Missed cooldowns come with a damage price, and you aren't blamed for time you were moving, stunned, out
  of mana or healing someone.
- Healers get their real reaction time to each health dip. Tanks get the seconds it took to win back mobs
  that turned on someone else.
- When your damage goes up, it tells you how much of the gain was your play and how much was gear, level
  and targets.
- Your character earns a title from how you fight, like "the Lone Storm, Crusader of the Arathi
  Highlands", along with a Player Type from how you spend your hours, a character sheet and your auction
  house profit.

## Contents

1. [What it is and who it helps](#what-it-is-and-who-it-helps)
2. [How it works, from key press to grade](#how-it-works-from-key-press-to-grade)
3. [The data it collects](#the-data-it-collects)
4. [How a run is graded](#how-a-run-is-graded)
5. [After each fight](#after-each-fight)
6. [A tour of every page and tab](#a-tour-of-every-page-and-tab)
7. [The Profile](#the-profile)
8. [What it does for each role and class](#what-it-does-for-each-role-and-class)
9. [Setup, settings, sharing and your files](#setup-settings-sharing-and-your-files)
10. [Limits](#limits)

## What it is and who it helps

projectArthas is an in-game add-on and a Windows app that work as a pair. The add-on records what you
press. The app joins that to the game's combat log, scores the run and tells you what cost you the most.

After a bad pull you usually know the group nearly died and have to guess at the cause. You may have
reacted late, or reacted on time and been out of range, or hit a spell that was still on cooldown. The
combat log can show the refusal, but it has no idea when you first pressed the key, how long you held it
or when you began to move. projectArthas has both halves.

It can help if you want to:

- find out why your damage is low, with the lost damage listed by cause
- know how quickly you react as a healer, and whose health dips you missed
- see which mobs left you as a tank and how long they took to get back
- learn which cooldowns and defensives sat unused, and when
- stop losing casts to movement, range, mashing or mouse clicks
- see what slows your leveling, from rest time and deaths to worn gear
- tell whether you improved or your gear did
- compare this week's dungeon run with last week's, even with a different group
- see where your playing hours go, and whether the auction house pays

Scores are judged against fixed numbers, so you can compare one run with another. Some categories still
depend on your group: Damage is your share of its total, and Group health counts everyone's deaths.

## How it works, from key press to grade

1. You enter a dungeon and the add-on starts recording by itself. Each event becomes one short line of
   text with a millisecond timestamp. The add-on does no analysis in the game.
2. The game writes its combat log as you play. The add-on turns the log and Advanced Combat Logging on at
   login, so you don't have to remember `/combatlog`.
3. While the app is open it follows the log and shows a card about 2 seconds after the last enemy in a
   fight dies. If an enemy is still alive, the fight closes after 10 seconds without new log lines.
   Fighting that resumes reopens the same fight and updates its card.
4. When you `/reload` or log out, the game saves the add-on's recording. The app picks it up a second or
   two later and opens the new run.
5. The app lines up the two records, splits the run into fights and pulls, scores it and saves the result.
   A long run takes up to about 20 seconds the first time and opens at once after that.

### Matching the two clocks

The add-on counts milliseconds and the combat log uses clock time, so the two have to be lined up. When a
recording starts, and each time you leave combat, the add-on catches the frame where the game's second
changes and writes down both clocks. At 144 frames per second that reading is good to about 3 ms.
Readings worse than 25 ms are thrown out, and slow drift is corrected between readings.

The app then pairs your successful casts with the same casts in the log. Once five or more match, it
shifts everything by the median gap. The Debrief shows the result, for example "42/45 casts matched,
corrected +8 ms, spread -6..9 ms". Reaction times and casts broken by movement depend on this step.

### Keys and clicks

The game calls a different handler for a key binding and a button click, and the add-on watches which one
fires. A click counts only when the mouse is over the button. This covers the game's main bar and extra
bars. Presses on bars drawn by other add-ons are recorded without a source.

## The data it collects

The add-on records only your own inputs, because no add-on can read another player's keyboard. Everything
about other players comes from the combat log, apart from each group member's name, class, race, group
finder role and level.

| Source | What it supplies |
| --- | --- |
| Your inputs (add-on) | Every action button press with its spell or item, key or mouse click, how long each key was held, and when you started and stopped moving |
| Your casts (add-on) | Sent, began, succeeded, failed, interrupted, channel start and end |
| Run events (add-on) | Combat start and end, target changes, your deaths, boss pulls and results, keystone start and completion, and notes you add with `/dscore mark` |
| Character snapshot (add-on) | Level, race, class, spells with ranks and base cooldowns, every worn item with its tooltip lines and enchant, your stats, talent and Legacy points, professions, and gear durability at each pull |
| Enemy types (add-on) | Name and creature type of hostile units you target, mouse over or see a nameplate for; up to 2,000 names, and no players |
| Your time (add-on) | Seconds per day spent hunting, questing, in dungeons, raids, PvP, professions, the auction house and mail, travelling, in town and away, with quests handed in, each level reached and each change of main hand; kept 60 days |
| Your trade (add-on) | Per day: time with the auction house open, money spent while it is open, and money arriving from auction mails, with the item count; no item, buyer or price |
| Combat log | Damage, healing, overhealing, enemies, kills, deaths, buffs, debuffs, interrupts, dispels, revives, boss names and the reason a cast was refused |
| Advanced Combat Logging | Health, mana, rage, energy, positions and the average item level of each player |

From these the app works out pulls and packs, who pulled, who each mob hit first, reaction times, idle
gaps, swing and shot timing, cooldown use, uptimes, health dips, your usual opening, the cooldown of each
spell you cast, the strangers you helped, and what 10 more attack power or spell power adds to your hits.

### How long it keeps things

| What | Kept |
| --- | --- |
| Recorded runs in the add-on | The last 15 (you can set 1 to 50); open-world runs are dropped first |
| Fights in the app | The last 5,000 |
| Spell book | One per character, learned from your casts and the snapshot |
| Time and trade counts in the add-on | 60 days |
| Input figures for the Profile | 60 days |
| Finished 15-day Profile blocks | Kept and never rewritten; blocks under 10 fights aren't saved |
| Scored runs | One file per run, about 350 MB for 25 runs, safe to delete |

The spell book learns a cooldown from your shortest gaps between casts, and two other gaps have to agree
within 5% before it is trusted. One quick cast after a cooldown reset can't throw it off. When the
snapshot has the game's own cooldown, the shorter of the two is used.

Your records stay on your PC. The app and the add-on contain no code that sends them anywhere. The time
and trade counts save no places, names, items or chat, and the strangers you helped are counted without
their names. A picture leaves only
when you make one with Share and paste it somewhere yourself.

## How a run is graded

Each category scores 0 to 100, and the weighted average is your total. Each one has a value that scores 0
and a value that scores 100. Activity, for example, scores 0 when you are busy for 55% of combat and 100
at 90%, so 72.5% is a 50. Running between packs costs nothing, because only time in combat counts.

S is 90 and up, A is 80, B is 70, C is 60, D is 45, and anything lower is an F.

There are three scorecards: healer, DPS and tank. Your role comes from your pick on the Group tab, then the
group finder, then your talents, then a guess from your spells.

| Category | Healer | DPS | Tank |
| --- | --- | --- | --- |
| Group health | 35 | | |
| Response | 35 | | |
| Efficiency | 20 | | |
| Damage | | 20 | |
| Holding mobs | | | 25 |
| Pickups | | | 25 |
| Survival | | 10 | 20 |
| Activity | | 15 | 10 |
| Cooldowns | | 10 | info |
| Interrupts | | 10 | info |
| Casting | 10 | 10 | 5 |
| Movement | info | 10 | info |
| Upkeep | | 5 | 10 |
| Input | info | 5 | 5 |
| Resource | | 5 | info |
| Pacing | 5 | 5 | 5 |
| Positioning | info | info | info |
| Hybrid bonus | up to +10 | | |

The weights are relative, and every one has a slider under Scoring weights. A category marked info is
shown without counting, and setting any weight to 0 does the same.

### What each category measures

| Category | What it measures | Scores 100 at | Scores 0 at |
| --- | --- | --- | --- |
| Group health | Deaths in the group and time with someone under 35% health | no deaths, nobody under 35% | each death costs 35 points, and time under 35% costs up to 40 |
| Response | Seconds from someone falling under 60% after taking damage to you starting a heal, HoT or shield on them | 1 s | 6 s, or half the dips missed |
| Efficiency | Overhealing on your heals and HoTs (70%) and mana (30%) | 15% overheal | 50% overheal |
| Damage | Your damage, pets included, against an even split of the group's | 130% of a share | 50% of a share |
| Activity | Combat time spent casting, channeling, on the global cooldown, shooting or swinging | 90% | 55% |
| Cooldowns | Damage lost to cooldowns left ready, as a share of what you could have done | none | 15% |
| Interrupts | Chances let through, and how fast you stopped the rest | none let through, 0.8 s | 60% let through, 2.5 s |
| Casting | Presses the game refused | 10% | 55% |
| Movement | Casts you cut short by moving | none | 3 a minute |
| Survival | Your deaths and time under 35% health | no deaths, never under 35% | each death costs 45 points, and time under 35% costs up to 40 |
| Upkeep | How long your class's buffs and DoTs were up | 90% | 40% |
| Input | Presses per successful cast (60%) and share made with the mouse (40%) | 1.3 presses, 10% clicks | 2.6 presses, 60% clicks |
| Resource | Time with rage or energy at its maximum | 2% | 20% |
| Holding mobs | Mobs that went for the tank first | 90% | 40% |
| Pickups | Seconds to get back a mob that turned to someone else | 1.5 s | 6 s, or half never back |
| Pacing | Pulls entered with at least 50% health (and 30% mana for mana users) and a first press within 3 s of your combat starting | 95% of pulls | 50% of pulls |
| Positioning | Melee: how often you were behind the target. Others: how often you took hits far from the tank | behind 80%, or far 5% | behind 20%, or far 50% |

The healer's hybrid bonus compares your damage with an even share of the group's, then multiplies it by
your Group health and Response scores. Damage done while everyone is above 80% health counts in full, and
the rest counts half. A healer who lets the group fall over for damage gets little or nothing, and there is
no bonus solo.

### What it won't punish

- Pressing an ability without enough rage or energy is treated as pooling.
- Healers aren't marked down for queueing the next heal early.
- A dip someone else healed within 6 seconds is left out of your Response, and a heal you were already
  casting counts as instant.
- Cooldowns of 60 seconds or more are held on trash and count only on bosses.
- Interrupts count only in runs where you used one, and only for enemy spells somebody interrupted at
  least once. If you dispelled anyone, dispels are judged too (100 at 1.5 s, 0 at 5 s) and the two are
  averaged.
- Upkeep judges only the buffs and DoTs you applied in that run.
- A pull you started yourself is always on time for Pacing.
- Movement is info only for melee players, who have few casts to cut.
- A Feign Death the log writes as a death is removed if you act again within 20 seconds without a
  resurrection.
- A category with no readings to judge steps aside, and the total comes from the rest.

Every category under 85 carries a tip with specifics, such as the player whose dips you were slowest to
answer, the cooldown that sat ready longest or the enemy spell you let through most. The Debrief leads with
the tip that costs you the most points and lists the next two under it.

## After each fight

Keep the app open and a small card slides in over the game after every fight, in dungeons, raids, the
open world and PvP. It needs only the combat log, so there is no `/reload`. The card shows the fight, how
much of your possible damage you did, one sentence of verdict, and your biggest gap or how you died. If you
only want it in dungeons and raids, one setting does that, and the other fights are still saved.

The verdict is the first of these that fits:

1. You died: who killed you, with what and for how much.
2. You mostly healed: the first thing that went well.
3. You did no damage.
4. The biggest finding, if it cost 3% of your damage or more, or anything at all in a fight under 90% of
   what was possible.
5. How close you came to the most you could have done, as a "Clean fight" at 90% or more.

With the app closed, the add-on still prints a line in chat after fights of 3 seconds or more, such as
`14 s - 31 presses (4 clicks), 2 refused, 1 interrupted`. You can keep that line to dungeons and raids too.

### Missed cooldowns

Each damage cooldown you cast in the last 7 days gets a row in every fight, whether or not you pressed it.
Possible is how many casts would have fit, and Missed is the ones you didn't make. A miss counts only if
the spell sat ready for 2 seconds or more with no excuse.

Excuses include moving (for spells with a cast time), being out of mana, being stunned or silenced,
healing someone who was low, a target that was nearly dead, the last moments of the fight, and having
nothing to hit. Time that isn't excused is priced as damage: free seconds divided by the cooldown, times
the spell's average hit.

### Real chances

Some spells can't always be used, and they are called out only when you had a chance:

- Exorcism, Holy Wrath, Polymorph and similar spells need an enemy of the right creature type.
- Execute and Hammer of Wrath need an enemy under 20% health.
- Overpower needs a dodge, Revenge a block, dodge or parry, and Riposte a parry, with 5 seconds to answer.
  Overpower and Revenge also need the right stance.

When the app can't know whether you had a chance, it never calls the spell unused.

### Idle time and auto attacks

Idle time is 2.5 seconds or more with nothing cast while you could act. Half of it counts as lost damage,
and only if you have a filler spell to press.

Melee swings, Auto Shot and wand Shoot have a hit table with speed, landed, crit, glancing, missed, dodged
and parried. Swings lost to gaps are counted, less time you were moving or stunned, and so are shots a cast
pushed back. Heroic Strike, Cleave, Raptor Strike and Maul fill the swing they replace.

### Danger and defensives

If you fall under 35% health, the fight page lists the hits that did it and the defensives you had ready.
It names none if you used one on yourself within 10 seconds. Forbearance rules out a paladin's shields,
and defensives that would end the fight for you, such as Vanish or Ice Block, are named only if you died.

## A tour of every page and tab

The left side has five pages: Dungeons, Raids, Fights, Habits and Profile. Most pages open on one large
figure, with a solid plate beside it naming the first thing to fix. Closed drawers hold the full numbers.
The window's title shows the version you are running.

### Dungeons and Raids

Each dungeon or raid lists its visits with their scores and grades. Picking the dungeon itself opens three
tabs:

- History charts your score on every visit against the grade bands and marks your best and your last. It
  names the category that keeps costing you points and shows each category visit by visit. Double-click a
  visit to open it.
- Bosses gives the average boss score on your last visit, a route with your weakest boss circled, and each
  boss's score over time. "Show the fight" jumps to it on the timeline.
- Records holds your best score, fastest clear, least time in combat, most killing blows, highest damage
  per second in a fight, longest run of S-grade fights, and deathless visits. It tells you when last visit's
  top fix would have beaten your best score.

Visits with less than 60 seconds of combat are shown without being compared.

### Inside a visit

A visit has five tabs.

The Debrief is the scorecard. It has your score, grade and verdict, the top fix and the next two, how much
of the run you spent in combat, your main measures, and where the points went. A grid scores every fight in
the run and circles the ones to review. Pick a fight to see its own card. "Show me" opens the moment on the
timeline, and the player picker shows anyone else's card.

Time in combat is information, not points: how much of the run, from the first pull to the end of the last
fight, you spent in combat. From five runs on, your range over your last five shows beside it. The pace belongs to the group, so
nothing is judged by it.

The Timeline puts the whole run on one clock. Its lanes are pulls, deaths, your Response (healers) or
Activity (everyone else), cast bars, spells, presses, movement, and health for you and the tank. The rest of
the group folds under one row. Presses are white for keys and orange for clicks, with red under mashing.
Scroll to zoom and drag to pan. The page lists every idle moment, longest first. Scored as a healer, it
lists how fast you answered each dip instead, slowest first, and shows your quiet moments without judging
them, since a healthy group needs no heal.

Pulls covers every pull: who started it, how many mobs and packs, who each mob went for, your health and
mana going in, and packs that joined mid-fight. It shows how your mana slid over the run and picks the one
pull to fix.

Spells ranks your abilities by damage and healing, with casts, casts per minute, refusals, crits,
overhealing and share, over the whole run, bosses or trash. It works for any player and has the melee and
shot hit tables. Picking a spell lights up its casts on the timeline.

Group ranks everyone from the combat log alone, so you are all judged on the same evidence. It shows where
you placed, what would move you up, a podium, and a card for each player with class, level, strengths,
weaknesses and a six-sided map of damage, healing, tanking, utility, kills and survival. You can correct
anyone's class or role here, which rescores the run.

### Group placing, awards and roasts

| Role | What counts |
| --- | --- |
| Tank | Holding mobs 40, Survival 35, Pickups 25, Damage 25 |
| Healer | Group health, Response, Efficiency and the hybrid bonus |
| DPS | Damage 60, Survival 25, Utility 15 (interrupts and dispels) |

Awards add 2 points each, up to 6, and roasts take 2 away. First place is the MVP.

| Award | For |
| --- | --- |
| Wrecking Ball | Most damage |
| Boss Bane | Most damage to bosses |
| Janitor | Most damage to trash |
| Patch Kit | Most healing by someone who isn't the healer |
| Shush | Most interrupts |
| Scrubber | Most dispels |
| Last Word | Most killing blows |
| Untouchable | The damage dealer who took the fewest hits |
| Spare Hands | The healer who found time to hurt things |
| Punching Bag (roast) | Most hits taken without being the tank |
| Carpet Sampler (roast) | Most deaths |
| Eager Beaver (roast) | Two or more pulls without being the tank |
| Overflowing Cup (roast) | Most overhealing |

### Fights

Fights lists every fight, newest first, with all the enemies in it. A fight's page shows the share of
possible damage you reached, the biggest gap, where the rest went, what went well, how you pulled, any
danger, and the group's numbers. "What you pressed" counts your presses in the fight by spell, by key and by
click, and opens the run's timeline at that fight. A drawer holds the full detail: abilities, cooldowns,
auto attacks, buffs, failed casts, idle time and resources. "Best previous on this target" compares only
with fights at about the same average item level.

### Habits

Habits reads the last 40 fights of the character you played most recently. It shows your efficiency over
the last 20 fights against the ones before, fight by fight, with level-ups and gear changes marked. Below
are the figures for this sitting: fights, kills, kills per hour, gap and rest between fights, and health
and mana at the pull.

The habits are sorted into Fix, Build and Keep. They cover efficiency, missed cooldowns, swings lost or not
landing, failed casts, forgotten pull buffs, deaths, low mana at the pull, unused defensives, damage spells
you know but never cast, empty gear slots, and gear that went into a pull broken or worn.

When your damage per second moves 5% or more, Habits splits the change. One part is your play, measured by
efficiency. The other is gear, level and what you fought.

## The Profile

Your last 15 days earn your character a title, such as "Relentless Crusader of the Arathi Highlands". Fixed
rules make it, with no AI and no chance involved, so the same fights always give the same title. You need 10
fights in the window, and it shows the character you played most recently.

The page holds:

- The crest: race, class, level, your title, your next two strongest traits in plain words, and up to two
  feats, such as your closest win or biggest pull beaten.
- The number behind the title, with the title you had in the 15 days before if it changed.
- One thing worth changing, or what is going well. It checks deaths, the ability left ready that cost the
  most, close calls with a defensive unused, spells you never cast, overhealing, unused cooldowns and badly
  wrong input, in that order.
- Signature: your top five spells, melee included, and your usual three-cast opening.
- Role mix and where you fight, with a marker when a share moved 5 points or more against the 15 days
  before.
- How you fight: five rows that suit a damage dealer, healer, tank or PvP player, plus casts cut short by
  moving.
- Hands: keys against clicks, presses per minute and refused presses, in a closed drawer. It never affects
  your title.
- Where your time goes: your Player Type and the share of your hours in each kind of play.
- Trade: your auction house in the last 15 days.
- All traits: every trait you have a score for, with its tier, what it counts and, on hover, how it is
  worked out from your own numbers.
- Character sheet: your gear, stats, abilities, talents and Legacy points.
- Earlier: each finished 15-day block with its title and Player Type, a history of who you were.

### How titles are built

A title is an epithet, a class noun and a place. The epithet comes from your strongest trait. The noun
comes from your talent tree: a Holy paladin is a Lightmender, Protection a Shieldsworn and Retribution a
Crusader. The place comes from where you fight, the creatures you beat most ("Bane of Beasts") or a people
you hunt ("Scourge of the Defias").

There are 39 traits, each scored 0 to 100 from one or two figures of your fights. Tier 1 begins at 35, tier
2 at 60 and tier 3 at 85, and each tier has its own epithet. A trait needs a minimum number of fights,
casts or hits, and is left out when the data is missing. The two ends of every bar were set by hand; they
don't compare you with other players.

| Family | What its traits measure |
| --- | --- |
| Healing | Overheal, fights nobody died |
| Tanking | Hits avoided |
| Pace | Time between fights, quick wins, fight length, longest sitting, longest run without a death |
| Nerve | Wins on the edge, wins under 10% health, deaths and lowest health, close calls answered, wins against three or more, wins one on one |
| Victory | Fights won, nobody got away, boss kills, player fights won, most beaten enemy |
| Weapon | Melee, auto shot and ability shares, top ability, main damage abilities, critical hits, procs and items |
| Craft of play | Possible damage reached, cooldowns used, casts not cut short, usual buffs at the pull, interrupts |
| Company | Fights alone, fights in a group, groupmates out-damaged, help for the group, strangers helped (Benefactor), revives cast (Lifegiver) |
| Road | Zones fought in, different enemies beaten |

Two particular traits at tier 2 or better unlock one of 29 named titles. Wins on the edge with wins against
three or more makes you the Cornered Lion. Fights alone with time between fights makes you the Lone Storm.
Lifegiver with Benefactor makes you the Open Heart.

Benefactor counts each player outside your group you buffed, healed or cleansed, once a day, and only when
you cast it on that player. Lifegiver counts every revive you cast. No names are saved.

### Your Player Type

The add-on counts where your time goes, and each part has its own bar. Your type is the part furthest over
its bar, and a second part can follow ("Huntmaster, and part Errant"). With nothing over its bar you are an
Adventurer. It needs 5 hours of play, and time away is left out.

| Part | What counts | Bar | Type |
| --- | --- | --- | --- |
| Hunting | Fights outside instances, and 90 seconds after one | 30% | Huntmaster |
| Questing | 5 minutes after a quest is taken, moves on or is handed in | 35% | Errant |
| Dungeons | Inside a dungeon | 30% | Delver |
| Raids | Inside a raid | 25% | Siegebreaker |
| PvP | Battlegrounds, arenas and any fight with an enemy player | 25% | Warmonger |
| Professions | Gathering, skinning and crafting | 20% | Artisan |
| Auction house and mail | Their windows open | 15% | Merchant Prince |
| Travelling | Flight paths and anything outside the rest | 35% | Wayfarer |
| In town | Resting, with none of the above | 35% | Hearthkeeper |

### Trade

Trade shows how long the auction house was open and its share of your play, how many items your sale mails
held, and your profit or loss, with profit per hour from 10 minutes on. Profit is money from auction mails
(sales and refunded bids, after the house's cut) less money spent while the auction house was open. A sale
counts when you collect its mail. If the game won't let the add-on read your mail, it says so instead of
showing a loss. Gold never appears on the crest, in titles or in Share.

### The character sheet

The sheet is what your character carried at the add-on's last reading:

- Gear: every piece on a line of item levels, in its rarity's colour, with every stat line as the game's
  tooltip writes it. Empty slots, your lowest piece and missing enchants are tagged.
- Stats: what your fights measured beside the game's own figures, and how much of each stat comes from your
  gear, from you and from buffs and enchants. It measures what 10 more attack power adds from your own
  swings, what 10 more spell power adds from your hits, and how your swings land against what you fought.
- Abilities: each one's share of your damage, the casts that do none, the spells you know and didn't cast,
  and a flag when you cast a lower rank than you know.
- Talents and Legacy: your points, by name.

## What it does for each role and class

Healers get the reaction time a meter can't show. A dip is someone falling below 60% health after taking
damage, and Response counts the seconds until you started a heal, HoT or shield on them. Instant and
channelled heals such as Holy Shock and Penance count. Healing is recognised from how it lands in the log,
so the card works for any healing class; the tips are worded with a Priest in mind.

Damage dealers get the reasons behind the number: gaps in Activity, damage left on cooldowns, casts broken
by moving, refused presses, and how fast they interrupt. Melee players see swings lost, and rage and energy
users see time spent capped.

Tanks see whether mobs went for them first and how long strays took to get back, judged on enemy melee
swings alone. An area spell on the healer doesn't count as a lost mob. These need only the basic combat
log.

Each class has its own upkeep list, defensives and talent roles:

| Class | Upkeep | Defensives checked | Roles by talent tree |
| --- | --- | --- | --- |
| Warrior | Battle Shout, Sunder Armor, Rend, Demoralizing Shout, Thunder Clap | Shield Wall, Last Stand | Arms, Fury DPS; Protection tank |
| Paladin | Seals of Righteousness and Command, Righteous Fury, Holy Shield | Divine Protection, Divine Shield, Lay on Hands, Blessing of Protection | Holy healer; Protection tank; Retribution DPS |
| Hunter | Hunter's Mark, Serpent Sting | Feign Death, Deterrence | DPS |
| Rogue | Slice and Dice, Rupture | Evasion, Vanish, Cloak of Shadows | DPS |
| Priest | Inner Fire, Shadow Word: Pain, Devouring Plague | Power Word: Shield, Desperate Prayer | Discipline, Holy healer; Shadow DPS |
| Shaman | Lightning Shield, Flame Shock | Shamanistic Rage | Restoration healer; Elemental, Enhancement DPS |
| Mage | Living Bomb | Ice Block, Ice Barrier, Mana Shield | DPS |
| Warlock | Corruption, Curse of Agony, Immolate | Death Coil, Howl of Terror | DPS |
| Druid | Moonfire, Insect Swarm, Rake, Rip | Barkskin, Frenzied Regeneration, Survival Instincts | Balance DPS; Restoration healer; Feral guessed from spells |

Some rules are written for one class:

- Pets' damage, pulls and interrupts count as their owner's when the log shows the pet being summoned.
- Auto Shot keeps a hunter busy for up to 2 seconds and isn't treated as a press.
- Rogues and cat druids are judged on a 1.0-second global cooldown.
- Power Word: Shield and Penance answer a dip, while Lightning Shield, Divine Shield and Holy Shield on
  yourself don't count as healing.
- Vampiric Embrace is passive healing and isn't judged.
- Seal of Command procs are left off the cooldown sheet.

You can replace the upkeep and defensive lists for any class with a `classes.json` file.

## Setup, settings, sharing and your files

### Getting started

You need Windows and the Forever client (Interface 16001, the `_forever_` folder). One setup file installs
the app and the add-on, and Python isn't needed.

1. Run the installer and pick your `_forever_` folder. It installs for your account only by default. The
   installer isn't code signed, so Windows may show a SmartScreen warning.
2. Close the game completely and start it again, then make sure projectArthas is ticked under AddOns. A
   `/reload` doesn't load new add-on files.
3. Type `/dscore watch`, press a few abilities and check that chat prints "key" or "click". Type it again
   to stop.
4. Set the game to borderless fullscreen so the after-fight card can show over it.
5. Run a dungeon, then `/reload` or log out. The run opens in the app by itself.

"Add fights from my old combat logs" in Settings fills in Fights, Habits and Profile from the logs you
still have, including fights you played while the app was closed.

### In the game

Recording starts by itself in dungeons. Raids, scenarios and delves, and everywhere else are switches in
the add-on's options, off by default. A small record button shows `REC` and the time, and right-clicking it
offers "Save now (reload)".

| Command | What it does |
| --- | --- |
| `/dscore` | Opens the add-on's options |
| `/dscore status` | Says whether it is recording and how many runs are saved |
| `/dscore start` and `stop` | Records by hand, anywhere |
| `/dscore mark [note]` | Drops a note into the recording |
| `/dscore watch` | Prints each press as key or click |
| `/dscore button` | Shows or hides the record button |
| `/dscore clear` | Deletes the saved runs |
| `/dscore char` | Takes a character snapshot and prints what the game returned |
| `/dscore probe` | Notes which game calls this client has, for bug reports |

### In the app

Settings has the game and combat log folders, and the after-fight card: on or off, dungeons and raids only,
kept up or fading after 4 to 30 seconds, left or right side, or dragged where you want it. The card never
takes focus, and clicks pass through it unless you are moving it.

There are two themes, Timeless and Classical, with Day, Night and Auto modes. The opening animations can be
turned off. Scoring weights has a slider for every category and role.

Share (or Ctrl+Shift+C) copies the whole page as a picture, including the part scrolled off screen, and
saves a PNG in `Pictures\projectArthas`. Right-click a visit or fight to rename or delete it.

Run with `live`, the app sits in the system tray and shows only the after-fight cards. Run from source, it
also has the commands `runs`, `report` and `replay`.

### Your files and your game

The app keeps its files in `%APPDATA%\dips-score`, a name left over from the app's old title. The add-on's
game folder is `dips-Score` for the same reason. Only one copy of the app runs at a time. Errors the app
recovers from go to `errors.log` for bug reports instead of closing it.

Neither part plays for you. The add-on turns on the combat log and Advanced Combat Logging if you leave
that setting on, and changes nothing else in the game. The app reads files and finds the game window to
place the card. The combat log grows about 5 MB an hour, and old logs can be deleted.

## Limits

- It works only with the Forever client on Windows.
- The scorecards were tuned for five-player dungeons. Raids are recorded and scored, but treat those numbers
  with more care.
- The scoring thresholds and trait bars are a first guess and may change. The weights are yours to change
  now.
- The log has no threat data, so who a mob went for is the first player it hit.
- Other players are judged on the combat log alone.
- The game saves the add-on's recording only on `/reload` or logout. A crash before that loses the run's
  presses and movement, though the fight cards have already been made.
- Without Advanced Combat Logging, Group health, Response, Resource, Pacing and Positioning can't be judged,
  and Survival counts only deaths.
- A run with no combat log has no healer or tank scorecard. The DPS card falls back to the add-on's
  categories.
- The log reports someone's health only when they are hit, healed or swing in melee, so a ranged player who
  takes no damage has gaps.
- Positioning's "behind the target" hasn't been confirmed on real data. Positioning is info only.
- Healing power isn't measured on the character sheet.
- The dungeon pages show one character at a time, the one that saved most recently.
- Exclusive fullscreen hides the after-fight card.

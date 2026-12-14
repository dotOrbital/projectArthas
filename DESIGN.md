---
name: projectArthas
description: "The Prince & The Crown — a Duolingo-warmth × Warcraft dungeon coach built on Adventurer's Field Notebook craft, Dual-Persona Arthas (Paladin Gold ↔ Helm-Masked Lich Frost), and native Edge WebView2 HTML."
world: prince-and-crown-notebook
colors:
  # Parchment Day (4A — Primary Daylight Look)
  notebook-day-bg: "#F6EFE2"
  notebook-day-surface: "#FFFDF8"
  notebook-day-surface2: "#EFE6D5"
  notebook-day-rail: "#3B281E"
  notebook-day-rail-on: "#4F372A"
  notebook-day-rail-tx: "#FAF3E6"
  notebook-day-rail-mu: "#D5C2AE"
  notebook-day-tx: "#231B15"
  notebook-day-tx2: "#4D3F34"
  notebook-day-mu: "#6E5E4F"
  notebook-day-border: "#D9CCB6"
  notebook-day-lip: "#C7B69B"
  notebook-day-track: "#E8DEC9"
  notebook-day-gold: "#B8811A"
  notebook-day-gold-bright: "#D49B2A"
  notebook-day-gold-bg: "#FBF1D9"
  notebook-day-frost: "#1A709E"
  notebook-day-frost-bright: "#38BDF8"
  notebook-day-frost-bg: "#E7F4FB"
  notebook-day-emerald: "#236B42"
  notebook-day-coral: "#B8441F"
  notebook-day-danger: "#B32B2B"
  notebook-day-quest-bg: "#235B3D"
  notebook-day-quest-border: "#19452D"
  notebook-day-quest-tx: "#FAF5E8"
  notebook-day-quest-mu: "#D1E7D8"
  notebook-day-quest-ac: "#F7D47A"
  notebook-day-sticky-bg: "#FEF5C4"
  notebook-day-sticky-border: "#E8D580"
  notebook-day-sticky-tx: "#2C2113"
  # Midnight Inkwell (4A — Second-Monitor Night Raid Look)
  notebook-night-bg: "#171514"
  notebook-night-surface: "#211E1C"
  notebook-night-surface2: "#2C2724"
  notebook-night-rail: "#120F0E"
  notebook-night-rail-on: "#28221F"
  notebook-night-rail-tx: "#F5EDE0"
  notebook-night-rail-mu: "#B6A796"
  notebook-night-tx: "#F5EDE0"
  notebook-night-tx2: "#D8CABA"
  notebook-night-mu: "#A59687"
  notebook-night-border: "#3E3630"
  notebook-night-lip: "#0D0B0A"
  notebook-night-track: "#141210"
  notebook-night-gold: "#E6B44C"
  notebook-night-gold-bright: "#F4C967"
  notebook-night-gold-bg: "#332917"
  notebook-night-frost: "#38BDF8"
  notebook-night-frost-bright: "#7DD3FC"
  notebook-night-frost-bg: "#152B3B"
  notebook-night-emerald: "#3CC97D"
  notebook-night-coral: "#F07343"
  notebook-night-danger: "#EF5B5B"
  notebook-night-quest-bg: "#1E4632"
  notebook-night-quest-border: "#357554"
  notebook-night-quest-tx: "#F7F2E8"
  notebook-night-quest-mu: "#C6E3D2"
  notebook-night-quest-ac: "#F7D47A"
  notebook-night-sticky-bg: "#37301C"
  notebook-night-sticky-border: "#6B5C2E"
  notebook-night-sticky-tx: "#FAF0CE"
  # Neo-Tactile Overlay (5G — Click-Through Over WoW)
  overlay-bg: "#1B202D"
  overlay-lip: "#0B0E14"
  overlay-tx: "#FFFFFF"
  overlay-mu: "#B0BDD0"
  overlay-clean: "#22D37A"
  overlay-frost: "#38BDF8"
  overlay-danger: "#F43F5E"
  overlay-gold: "#FFB800"
typography:
  display:
    fontFamily: "'Fraunces Variable', Fraunces, Georgia, serif"
    fontSize: "76px"
    fontWeight: 800
    lineHeight: 0.9
    letterSpacing: "-0.025em"
  headline:
    fontFamily: "'Fraunces Variable', Fraunces, Georgia, serif"
    fontSize: "32px"
    fontWeight: 800
    lineHeight: 1.1
  body:
    fontFamily: "'Nunito Sans Variable', 'Nunito Sans', system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.45
    fontFeature: "tnum"
  mono:
    fontFamily: "'JetBrains Mono Variable', 'JetBrains Mono', monospace"
    fontSize: "13px"
    fontWeight: 700
    fontFeature: "tnum"
  hand:
    fontFamily: "'Caveat Variable', Caveat, cursive"
    fontSize: "22px"
    fontWeight: 700
rounded:
  card: "14px"
  button: "11px"
  tile: "8px"
  pill: "9999px"
---

# Design System: projectArthas — *"The Prince & The Crown"*

> Supersedes the earlier PyQt6-constrained "Race Sheet" system. Legacy PyQt6 tokens in `src/dips_score/ui/tokens.py` remain frozen for `--legacy-qt` compatibility until Phase 4 retirement.

## Creative North Star

**Duolingo's tactile warmth and cheeky habit loops — reborn through Warcraft's most iconic duality: Golden Paladin Arthas cheering your clean streaks, and Helm-Masked Lich King Arthas playfully roasting your idle cooldowns.**

Locked hybrid slice contract:
- **4A (Surfaces):** Warm stitched parchment (`#F6EFE2`), stacked-paper tactile cards (`#FFFDF8`, `14px` radius, `4px` chunky bottom lip), Espresso Leather rail (`#3B281E`) with bookmark tab dividers, plus companion **Midnight Inkwell** dark mode (`#171514` / `#211E1C`) for second-monitor night comfort.
- **4B (Typography):** Self-hosted offline `.woff2` variable fonts: `Fraunces` (headings & hero score), `Nunito Sans` (`tabular-nums` UI/data), `Caveat` (strictly sticky-note roasts & hand-circled fight note), `JetBrains Mono` (timers & point deltas). Zero external font CDN calls.
- **5C (Arthas Emote Stickers):** 4 die-cut transparent WebP stickers (`paladin-cheer`, `paladin-wink`, `lich-peek`, `lich-facepalm`) with Lich Mode wearing the full **Helm of Domination** crown-helm & face mask.
- **4D (Hero & Fix #1):** Giant `Fraunces` score beside a glossy 3D **Wax Seal** (`Crimson` B/C/D, `Antique Gold` S/A) + Arthas sticker & tilted sticky note; brass-tacked Forest-Green **Coach's Note** with frost corner (`3F`) and 3D pressable **"Pin Quest to Journal"** CTA.
- **4E (Data Viz & Grid):** Role-dynamic ruler-ticked Effectiveness bullet bars (`90%` dashed target), collectible **Enamel Trait Pins**, and an 8-column Fights Grid with gold boss stars and amber hand-circled `"review these 4!"` route.
- **3F (Motivation Loops):** Top **Light vs. Frost Tug-of-War Mastery Bar**, **Frostfire Streak** pill, and **Ice-Shatter → Golden Sunburst Thaw** celebration on 2-tier Coach Quest completion (Live Pull `0/10` vs. Next-Run Checkpoint).
- **5G (Click-Through Overlay):** Frameless translucent neo-tactile dark HUD (`390px`) over WoW with `5C` stickers, combo pill, bouncy `Anime.js` entrance, optional local Web Audio cues (default off), and 1-line compact toggle.
- **5H + 2H (Dual Discord Share Cards):** Switchable **Arcade Podium & Roasts Card (`5H`)** and **Collectible Hearthstone Foil Trading Card (`2H`)**, exported at 2× DPI via `html-to-image` + Win32 dual `CF_DIB`/`PNG` clipboard.

## Core Functional & Accessibility Rules

1. **3-Second Alt-Tab Read:** Hero score, Arthas reaction, and the single priced `#1 Fix` always dominate the first viewport.
2. **Never Color Alone:** Grade letters (`S A B C D F`), numbers, and explicit labels accompany every color encoding.
3. **WCAG AA Contrast:** All body text clears `>= 4.5:1` and large figures clear `>= 3:1` in both Parchment Day and Midnight Inkwell Dark.
4. **Reduced Motion & Mute Respect:** `@media (prefers-reduced-motion: reduce)` settles all animations instantly; sound defaults to `False`.
5. **100% Offline Privacy:** Zero external network requests from the HTML UI (`Content-Security-Policy: default-src 'self'`).

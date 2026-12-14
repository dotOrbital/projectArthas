# Visual & UI Design Guidelines — WoW Combat Log Analyzer (Multi-Role)

This document is the binding visual standard for all HTML slide decks, SVG charts, Markdown report graphics, and future web or CLI-generated dashboards across **Healer**, **Tank**, and **DPS** reviews. Every visual surface is a **Read** surface: players and coaches study dense combat-log numbers to spot one or two concrete habits. Clarity, editorial restraint, and domain craft outrank spectacle.

## 1. Visual World: The Archival Combat Ledger

We reject generic dark-mode SaaS dashboards. Our visual world pairs **printed field-report ledgers** with **modern Swiss sports analytics** (high-contrast ink on warm paper, hairline rules, tabular data precision, and domain-grounded cartographic color).

### Color Tokens

| Token | Hex | Role |
|---|---|---|
| `--paper` | `#F5F0E6` | Primary page and slide ground (warm archival linen) |
| `--paper-sheet` | `#FAF7F0` | Elevated crisp paper for chart frames, grade stamps, and footer bar |
| `--paper-recessed` | `#EBE3D3` | Secondary shaded zone for sidebars and summary callouts (flat, zero blur) |
| `--ink` | `#1C1917` | Primary headings, strong rules, and body anchor (contrast >12:1 on `--paper`) |
| `--ink-secondary` | `#534D46` | Primary prose, table values, and axis labels |
| `--ink-muted` | `#70685F` | Running metadata, captions, and timestamps (contrast >=4.5:1) |
| `--rule` | `#CFC5B4` | Hairline dividers between rows, columns, and sections |
| `--rule-strong` | `#9C9180` | Table headers, chart axes, and structural borders |
| `--slate` | `#1E3A5F` | Neutral telemetry, Tank role tag, DPS bars, reference ink |
| `--pine` | `#1F5E3B` | Strengths, healing throughput, Healer role tag, 0% waste callouts |
| `--ochre` | `#8C5A10` | Caution, developing bands (`C`/`B-`), 60% mana floor line |
| `--vermilion` | `#A83222` | Fault deaths, OOM dips (`<10%`), critical fixes, needs-work gaps |

*Tint fills for table rows and flat status tags only:* `--paper-tint-good: #E2EDE6`, `--paper-tint-warn: #F4EAD6`, `--paper-tint-bad: #F4E2DE`. Never use neon or saturated translucent fills.

*One contrasting dark-ink band (pacing rule):* High-stakes forensic slides (such as Death Attribution) may use one contrasting warm-charcoal ground (`--charcoal: #1C1917`, `--charcoal-sheet: #26221F`, `--charcoal-rule: #3F3934`, `--charcoal-ink: #F5F0E6`, `--charcoal-muted: #B8AEA0`) to break visual monotony across a multi-slide deck without introducing neon glow or glassmorphism.

## 2. Typography

| Role | Font Family | Rules |
|---|---|---|
| Display & Headings | `Newsreader` (optical serif) | `600` to `700` weight, `letter-spacing: -0.02em`, `text-wrap: balance`, never gradient-clipped |
| Body, Labels & Tables | `Plus Jakarta Sans` | `400` to `700` weight, body measure capped at `65-75ch`, line-height `1.48-1.55` |
| Combat Telemetry Only | `JetBrains Mono` | Strictly for timestamps (`-1.83s`), pull numbers, raw scores, and numeric columns with `font-variant-numeric: tabular-nums` |

Never default to `Space Grotesk + Inter` or system display faces, and never use monospace as decorative costume on prose or headings.

## 3. Hard Bans (Zero AI Slop)

Any output violating these rules fails visual review and must be rebuilt before shipping:

1. **No dark-slate neon glow worlds:** Never use `#070b14` / `#0f172a` backgrounds with radial cyan, violet, or magenta glow blobs.
2. **No kickers or eyebrow pills above headings:** Delete every uppercase rounded `.eyebrow` badge above `<h1>` or `<h2>`. Headings carry their own weight; running metadata belongs in a quiet top hairline bar.
3. **No glassmorphism or zero-offset halos:** Never use `backdrop-filter: blur(...)`, `::before` glass sheen overlays, or glowing circular grade orbs (`box-shadow: 0 0 40px ...`).
4. **No nested cards or card-grid monotony:** Never wrap every list item inside a box inside a card, and never ship a 4-card hero-metric grid. Use hairline-divided ledger strips, broadsheet columns, and clean tables instead.
5. **No one-sided left borders on rounded boxes:** Never style timelines or callouts as `border-left: 3px solid ...` on rounded rectangles. Use tabular rows with flat full-row tinting or top hairline rules.
6. **No gradient text:** Emphasis comes from optical serif size, weight, and spacing.
7. **No rounded pill spam:** Role and status tags use crisp rectangular borders (`border-radius: 0` or `2px`), never `border-radius: 999px` neon badges.
8. **No emojis or Unicode glyphs as an icon system:** Use typographic numerals, clean text labels, or consistent single-weight SVG geometry.
9. **No explanatory captions under charts or visuals:** Every chart must read directly via inline data labels, crisp axes, and threshold lines. Never append a `.chart-caption` paragraph explaining what the chart shows.
10. **No repeated top chrome or uniform per-slide fade-ins:** Put the run ID once in the footer rather than repeating a header bar on every slide, and never run an identical fade-in tween on every slide transition.

## 4. Layout & Multi-Role Extensibility

- **Vary slide and section composition:** No two consecutive slides may share the same layout skeleton. Alternate between typographic cover + hairline ledger strip, asymmetric chart + table split, broadsheet vertical-divider columns, chronological combat-log tables, full-bleed time-series charts, and recessed-sidebar action plans.
- **Role-neutral data surfaces:** Party tables, throughput charts, and death forensics must always support Tank, Healer, and DPS metrics cleanly from the same JSON schema (e.g., Tank mitigation/interrupts/threat holds, DPS damage/kicks/avoidable hits, Healer triage/mana/dispels).
- **One elevation system:** Declare elevation once via crisp `1px` or `1.5px` hairline rules and flat surface stepping (`--paper` -> `--paper-sheet` -> `--paper-recessed`). Avoid wide soft drop shadows.

## 5. Charts, Libraries & Motion Restraint

- **Chart.js / bklit-ui / SVG charts:** Render on `--paper-sheet` (`#FAF7F0`) with subtle stone gridlines (`rgba(156, 145, 128, 0.25)`), crisp `2px` bar corners, direct inline numeric labels on bars, zero neon gradients, zero explanatory captions underneath, and explicit threshold reference lines where domain rules apply (such as the `60%` offensive mana floor and `10%` OOM line).
- **GSAP, Anime.js & Interactive Moments:** Never run an identical `y` / `opacity` fade-in on every slide. Switch slides crisply and spend interaction budget on **1–2 domain-native interactive moments** per deck (e.g., a live `Beginner` / `Intermediate` rubric toggle that updates grades and charts in place, and an interactive Death Replay scrubber that animates the victim's HP bar across combat-log timestamps). Limit numeric count-ups (`Anime.js`) to the opening cover once per session, and honor `prefers-reduced-motion: reduce`.
- **Browser surface & touch craft:** Always theme `::selection`, `:focus-visible`, custom scrollbars, and `tabular-nums` from the palette. Keep all interactive controls at `>=44px` tap height with tactile hover/active press feedback (`translateY(-1px)` / `translateY(1px)`), a keyboard `.skip-link`, `aria-current="step"` on active slide tabs, and `aria-pressed` on toggles.

## 6. Pre-Ship Verification Checklist

Before presenting any HTML deck, SVG chart, or UI mockup:

1. Confirm zero `.eyebrow` kickers, zero `.chart-caption` paragraphs, zero repeated `.running-meta` bars, zero gradient text, zero `backdrop-filter`, zero glowing orbs, and zero nested cards.
2. Confirm body contrast >=4.5:1 and heading contrast >=3:1 on `--paper`, `--paper-recessed`, and any contrasting `--charcoal` slide.
3. Confirm all visible prose passes `healer_report_voice_prompt.md` (`0` em/en dashes, `0` bold list labels, `0` stock AI words, ~60–80 words per screen, grade-calibrated tone).
4. Confirm strict `fact-agree` parity: every number across cover, tables, charts, and callouts uses one consistent rounding matching `*_scored.json`.
5. Test keyboard navigation (`ArrowLeft`, `ArrowRight`, `Space`, `.skip-link`), `44px` control targets, `aria-current` / `aria-pressed` states, and mobile single-column collapse (`<900px`).

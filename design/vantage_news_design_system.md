---
name: "Vantage News — Premium Newspaper Design System"
description: "Authoritative Nigerian broadsheet digital publishing system balancing editorial serif gravitas with crisp modern interface precision."
---

## Overview

Vantage News is a premium Nigerian digital newspaper built on authority, editorial independence, and modern publishing clarity. Taking inspiration from classic broadsheet traditions while remaining entirely original, the system pairs high-contrast ink-black typography on crisp paper-white and warm off-white newsprint surfaces with selective, disciplined use of editorial crimson (`#B4232D`) and warm gold (`#D6A84B`).

The design language is **Editorial Broadsheet Minimalism**: generous negative space, crisp 1px hairline column rules, structured 12-column grids, and zero decorative clutter. Red is reserved strictly for breaking news, active navigation indicators, live tags, and critical editorial highlights—never as a dominant background fill.

## Colors

The palette anchors on Paper White (`#FFFFFF`) and Warm Newsprint Off-White (`#F7F7F5`) grounds, paired with deep Ink Black (`#111827`) for authoritative readability. Primary Red (`#B4232D`) signals urgency and active editorial focus, while Accent Gold (`#D6A84B`) marks special investigations, opinion columns, and edition badges.

- **Primary (`#B4232D`):** Editorial crimson used selectively for breaking news badges, active navigation underlines, and primary subscription CTAs.
- **Ink Black (`#111827`):** Deep charcoal-black for headlines, masthead wordmark, and primary body copy.
- **Paper White (`#FFFFFF`) & Off-White (`#F7F7F5`):** Crisp primary canvas and subtle secondary newsprint surface for sidebars, newsletters, and grouped editorial modules.
- **Border (`#E5E7EB`) & Muted Text (`#64748B`):** Hairline column dividers and secondary metadata (timestamps, read times, photo credits).
- **Accent Gold (`#D6A84B`):** Restrained distinction for Investigative Reports, Opinion mastheads, and Premium Edition markers.

```yaml
colors:
  primary: "#B4232D"
  on-primary: "#FFFFFF"
  primary-soft: "#FFEDEB"
  on-primary-soft: "#68000F"
  ink-black: "#111827"
  paper-white: "#FFFFFF"
  off-white: "#F7F7F5"
  border: "#E5E7EB"
  muted-text: "#64748B"
  accent-gold: "#D6A84B"
  on-accent-gold: "#261900"
  surface: "#FFFFFF"
  on-surface: "#111827"
  surface-variant: "#F7F7F5"
  on-surface-variant: "#404758"
  outline: "#E5E7EB"
```

## Typography

A three-family editorial hierarchy balances broadsheet gravitas with digital legibility:
- **Playfair Display** drives the masthead wordmark, display headlines, and section headers (`H1`–`H3`) with high-contrast serif authority.
- **Source Serif 4** renders long-form article reading copy, lead summaries, and editorial pull-quotes for comfortable sustained reading.
- **Inter** powers all interface chrome: navigation links, category eyebrows, timestamps, author metadata, captions, and form controls.

```yaml
typography:
  display-lg:
    fontFamily: "Playfair Display"
    fontSize: 48px
    fontWeight: 800
    lineHeight: 54px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Playfair Display"
    fontSize: 30px
    fontWeight: 800
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Playfair Display"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  headline-lg-mobile:
    fontFamily: "Playfair Display"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Playfair Display"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-sm:
    fontFamily: "Playfair Display"
    fontSize: 18px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0px
  article-body:
    fontFamily: "Source Serif 4"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 27px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Source Serif 4"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.2px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.5px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 14px
    letterSpacing: 0.8px
  caption:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop (`1440px`) uses a centered `1280px` content container with a **12-column grid** (`24px` column gutters, `80px` outer page margin at `1440px`). Tablet (`768px`) collapses to an 8-column grid with `24px` page margins. Mobile (`390px` and `360px`) uses a single-column reading flow with `16px` page margins. Every spacing decision adheres strictly to an **8-point spacing system** (`4px` micro half-step, `8px`, `16px`, `24px`, `32px`, `48px`, `64px`).

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 32px
  2xl: 48px
  3xl: 64px
```

## Elevation & Depth

Vantage News rejects heavy drop shadows and glassmorphic blurs in favor of **Crisp Editorial Rules**. Visual separation is achieved through 1px solid hairline borders (`#E5E7EB`), intentional whitespace, and tonal contrast between Paper White (`#FFFFFF`) and Newsprint Off-White (`#F7F7F5`). Dark-mode/ink-black bands (such as the footer or special investigation spotlight) create unmistakable structural anchors without elevation shadows.

## Shapes

Sharp, disciplined newspaper geometry reinforces credibility. Containers, photography frames, and buttons use minimal corner radii (`0px` to `4px`), reserving full pill radii strictly for live status indicators or author avatars.

```yaml
rounded:
  none: 0px
  sm: 2px
  DEFAULT: 4px
  md: 6px
  lg: 8px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp, immediate, and understated. Hover states on headlines use subtle color shifts or hairline underlines within `120ms`. Nothing bounces or loops decoratively, and all animations respect `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Authoritative, balanced, incisive, and free of sensationalism. Headlines are factual, active-voice, and grounded in Nigerian and African current affairs.
- **Capitalisation:** Navigation items, category labels, and edition tags use uppercase tracking (`POLITICS`, `BREAKING`, `INDEPENDENT JOURNALISM. CLEAR PERSPECTIVES.`). Headlines use sentence case for modern broadsheet readability.
- **Dates & Numbers:** Full Nigerian editorial date format (`Monday, December 21, 2026`), `tabular-nums` for rankings, timestamps (`14 mins ago`), and read times (`5 min read`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`

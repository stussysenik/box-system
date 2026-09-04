# BOX SYSTEM — Examples

Five complete `box.md` documents demonstrating real-world layouts. Each is a valid document that compiles to production HTML/CSS.

---

## Example 1: App Shell (Sidebar + Header + Main)

The classic admin dashboard shell. A fixed header spans the top, a fixed-width sidebar runs along the left, and the main content fills the remaining space. On mobile, the sidebar collapses to a top bar and content stacks vertically.

```box.md
// App Shell — sidebar + header + main content
box root { size: 100vw x 100vh; role: container }
box header { size: auto x 64px; padding: 0 24px }
box sidebar { size: 280px x auto; padding: 16px }
box main { size: 1fr x auto; padding: 24px }
box content { size: auto x auto }

root -> down header
header => fill top
root -> down sidebar
sidebar => fill left
sidebar -> right main gap: 0
main -> down content

where sidebar never overflow
where main never overflow
where header never overlap

at mobile(375px) {
  root -> down header
  header => fill top
  root -> down sidebar
  sidebar => fill top
  sidebar { size: auto x 56px }
  root -> down main
}
```

**Key ideas:**
- `header => fill top` pins the header to the root's top edge and stretches it full-width.
- `sidebar => fill left` pins the sidebar and stretches it full-height.
- `sidebar -> right main` declares the horizontal relationship between sidebar and main.
- The breakpoint redefines the layout hierarchy for narrow viewports.

---

## Example 2: Dashboard (Navbar + Content Grid)

A metrics dashboard with a top navbar and a responsive grid of stat cards. Cards flow right and wrap, maintaining equal widths via `1fr`.

```box.md
// Dashboard — navbar + responsive card grid
box root { size: 100vw x 100vh; role: container }
box navbar { size: auto x 56px; padding: 0 24px }
box content { size: auto x 1fr; padding: 24px }
box card { size: 280px x 200px; padding: 20px; role: container }
box metric { size: auto x auto; role: text }
box label { size: auto x auto; role: text }
box sparkline { size: auto x 64px }

root -> down navbar
navbar => fill top
root -> down content
content -> right card gap: 20px wrap
card -> down metric
metric -> down label gap: 4px
label -> down sparkline gap: 12px

where card never overlap
where card never overflow

at tablet(768px) {
  content -> right card gap: 16px wrap
  card { size: 1fr x 180px }
}

at mobile(375px) {
  content -> down card gap: 12px
  card => fill
}
```

**Key ideas:**
- `card` uses a fixed `280px` width as the base; `1fr` takes over at breakpoints.
- `wrap` enables responsive wrapping without media query logic in the base document.
- Breakpoints progressively simplify the layout: grid -> single column.

---

## Example 3: Card Grid (Responsive Card Layout)

A product or article grid where each card has an image, title, description, and action. Cards are equal-width and reflow across viewport sizes.

```box.md
// Card Grid — responsive product cards
box root { size: 100vw x auto; padding: 32px }
box grid { size: auto x auto }
box card { size: 320px x 400px; padding: 16px; role: container }
box image { size: auto x 200px; role: image }
box body { size: auto x auto; padding: 12px 0 }
box title { size: auto x auto; role: text }
box description { size: auto x auto; role: text }
box actions { size: auto x 44px }

root -> right card gap: 24px wrap
card -> down image
image -> down body
body -> down title
title -> down description gap: 8px
description -> down actions

where card never overlap
where card never overflow

at tablet(768px) {
  root -> right card gap: 16px wrap
  card { size: 1fr x 380px }
}

at mobile(375px) {
  root -> down card gap: 16px
  card => fill
  image { size: auto x 180px }
}
```

**Key ideas:**
- `card` has a fixed base width (`320px`) but becomes `1fr` at tablet, filling available space.
- The `wrap` modifier on `root -> right card` handles reflow automatically.
- Internal card structure (image -> body -> title -> description -> actions) is a pure vertical flow.

---

## Example 4: Centered Auth Screen

A login/signup screen centered on a full-viewport background. The auth card is horizontally and vertically centered, with a clean vertical flow of form elements.

```box.md
// Centered Auth Screen — login card centered on viewport
box root { size: 100vw x 100vh; role: container }
box card { size: 420px x auto; padding: 48px; role: container }
box brand { size: auto x auto; role: text }
box title { size: auto x auto; role: text }
box subtitle { size: auto x auto; role: text }
box form { size: auto x auto }
box field { size: auto x 64px; padding: 8px 0 }
box label { size: auto x auto; role: text }
box input { size: auto x 48px }
box actions { size: auto x auto }
box submit { size: auto x 52px }
box alt { size: auto x auto; role: text }

card >> center root
card -> down brand
brand -> down title gap: 4px
title -> down subtitle gap: 24px
subtitle -> down form
form -> down field
field -> down label
label -> down input gap: 8px
input -> down actions gap: 24px
actions -> down submit
submit -> down alt gap: 16px

where card fits root
where card never overflow

at mobile(375px) {
  card => fill
  card { size: auto x auto; padding: 32px 24px }
}
```

**Key ideas:**
- `card >> center root` handles both horizontal and vertical centering in one declaration.
- `where card fits root` asserts the card must always fit within the viewport — the auditor flags violations.
- At mobile, the card attaches to fill the entire viewport (`=> fill` with implicit parent).

---

## Example 5: Settings Page (Two-Column Form)

A settings or profile page with a left navigation sidebar and a right-hand form. Form fields are two-column pairs (label + input), demonstrating horizontal flow within a vertical stack.

```box.md
// Settings Page — sidebar nav + two-column form
box root { size: 100vw x 100vh; padding: 32px }
box nav { size: 220px x auto; padding: 8px }
box main { size: 1fr x auto; padding: 0 32px }
box section { size: auto x auto }
box heading { size: auto x auto; role: text }
box field { size: auto x 72px; padding: 12px 0 }
box label { size: 180px x auto; role: text }
box input { size: 1fr x 44px }
box hint { size: 1fr x auto; role: text }
box actions { size: auto x 48px; padding: 24px 0 }
box save { size: 120px x 44px }
box cancel { size: 100px x 44px }

root -> right nav gap: 0
nav -> right main
main -> down section
section -> down heading
heading -> down field gap: 8px
field -> right label
label -> right input gap: 16px
input -> down hint gap: 4px
field -> down actions
actions -> right save gap: 12px
save -> right cancel

where input never overflow
where main never overflow
where field never overlap

at tablet(768px) {
  root -> down nav
  nav => fill top
  nav { size: auto x 48px }
  root -> down main
  main { size: auto x 1fr }
}

at mobile(375px) {
  root -> down nav
  nav => fill top
  root -> down main
  main { size: auto x 1fr; padding: 0 16px }
  field -> down label
  label -> down input
}
```

**Key ideas:**
- `field -> right label` + `label -> right input` creates the two-column form layout within each field.
- `field -> down actions` breaks back to vertical flow for the button row.
- `actions -> right save` and `save -> right cancel` place buttons side by side.
- Breakpoints progressively collapse: two-column form -> single column.

---

## Pattern Summary

| Layout | Core Technique |
|---|---|
| App shell | `=> fill top` + `=> fill left` + `-> right` for remaining space |
| Dashboard | `-> right card gap: N wrap` for auto-wrapping grids |
| Card grid | Fixed base width + `1fr` at breakpoints + `wrap` |
| Centered auth | `>> center parent` for bidirectional centering |
| Settings | Nested `-> right` inside `-> down` for two-column forms |

Each example compiles to a complete, responsive HTML/CSS document. The breakpoint system means you write the base layout once and only specify what changes at narrower widths.

# OPENSPEC — How this project makes changes

This directory holds **proposals** (specs) for changes to Valoric. A proposal
describes a change *before* the change is made, so the work is decided by
architecture and evidence, not by whoever is typing at the moment.

## When to write a proposal

- Any change that touches more than one subsystem (`packages/*`).
- Any change to the IR (`packages/core/src/ir.ts`, `types.ts`) — the IR is the
  constitution (see `VISION.md` §3); treat IR changes as load-bearing.
- Any new subsystem, functor, or fold pass.
- Build-out phases (see `VISION.md` §6).

Trivial changes (typos, single-file docs, CSS) may skip the proposal — use
judgment.

## Anatomy of a proposal

One markdown file per proposal, named `<kebab-case-title>.md`:

```
# <Title>

## Goal
One sentence: what this changes and why.

## Context
What exists today that this builds on (reference real modules/functions).
What invariant or seam it touches (see VISION.md §3, §5).

## Proposal
The concrete change. Be specific — module names, function signatures, new
types. Prefer "add this" over "improve".

## Invariants affected
Which of VISION.md §3's invariants this touches, and how it preserves (or
deliberately changes) each. If none, say so.

## Build-out phase
Which phase of VISION.md §6 this belongs to.

## Proof / acceptance
How you'll know it works. A command that must pass, a behavior the hub must
show, an invariant that must hold.
```

## Lifecycle

1. **Draft** — write the proposal in `openspec/`.
2. **Review** — confirm it's consistent with `VISION.md`. If it contradicts the
   constitution, either amend the proposal or amend the constitution
   deliberately (and say so).
3. **Implement** — build it. Keep diffs minimal and readable.
4. **Archive** — when merged and verified, the proposal is done. Keep it for
   the record; move nothing.

## The constitution wins

`VISION.md` outranks instinct. If a proposal is exciting but contradicts the
constitution, the proposal loses (or the constitution is amended on purpose,
with a stated reason). This is the whole point of writing the vision down.

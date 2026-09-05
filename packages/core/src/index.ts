// ============================================================
// BOX SYSTEM — Core Engine
// Zero-dependency TypeScript layout compiler.
//
// Pipeline: box.md text → AST → IR → functor → HTML + CSS
//
// Adding a new CSS library? Write one functor. The IR and
// pipeline stay the same.
// ============================================================

export { compileBox } from './compiler.js'
export { parse } from './parser.js'
export { buildIR } from './ir-builder.js'

// Functors — swap these to target different CSS libraries
export { CSSFunctor } from './functor-css.js'
export { TailwindFunctor } from './functor-tailwind.js'
export { StyleObjectFunctor } from './functor-style-object.js'
export { UnoCSSFunctor } from './functor-unocss.js'
export { TachyonsFunctor } from './functor-tachyons.js'

// Types
export type * from './types.js'
export type * from './ir.js'

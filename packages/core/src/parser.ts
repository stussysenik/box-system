// ============================================================
// BOX SYSTEM - Parser
// Transforms box.md text into a structured BoxDocument AST.
// Recursive descent, zero dependencies.
// ============================================================

import type {
  BoxDocument,
  BoxObject,
  Length,
  Spacing,
  Morphism,
  Direction,
  AlignTarget,
  Edge,
  Relation,
  Constraint,
  Predicate,
  Breakpoint,
  Role,
} from './types.js'

// -- Tokenizer ------------------------------------------------

type TokenType =
  | 'ident' | 'number' | 'arrow' | 'align' | 'attach'
  | 'colon' | 'comma' | 'lparen' | 'rparen' | 'lbrace'
  | 'rbrace' | 'at' | 'keyword' | 'eof'

interface Token {
  readonly type: TokenType
  readonly value: string
  readonly line: number
}

const KEYWORDS = new Set([
  'box', 'size', 'padding', 'margin', 'radius', 'fill', 'role',
  'gap', 'wrap', 'flex', 'where', 'at', 'in', 'never', 'fits',
  'right', 'down', 'left', 'up', 'h', 'v',
  'center', 'top', 'bottom', 'fill',
  'container', 'leaf', 'text', 'image', 'overlay',
  'overlap', 'overflow', 'clip', 'auto',
])

const DIGITS = '0123456789'
const UNIT_CHARS = /[a-zA-Z%]/

function isDigit(c: string): boolean {
  return c >= '0' && c <= '9'
}

function tokenize(input: string): ReadonlyArray<Token> {
  const tokens: Token[] = []
  let i = 0
  let line = 1

  while (i < input.length) {
    const ch = input[i]!

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === ';') { i++; continue }
    if (ch === '\n') { line++; i++; continue }

    // Line comments
    if (ch === '/' && input[i + 1] === '/') {
      while (i < input.length && input[i] !== '\n') i++
      continue
    }
    // Block comments
    if (ch === '/' && input[i + 1] === '*') {
      i += 2
      while (i < input.length && !(input[i] === '*' && input[i + 1] === '/')) {
        if (input[i] === '\n') line++
        i++
      }
      i += 2
      continue
    }

    // Two-char operators
    const two = input.slice(i, i + 2)
    if (two === '->') { tokens.push({ type: 'arrow', value: '->', line }); i += 2; continue }
    if (two === '>>') { tokens.push({ type: 'align', value: '>>', line }); i += 2; continue }
    if (two === '=>') { tokens.push({ type: 'attach', value: '=>', line }); i += 2; continue }

    // Single-char operators
    if (ch === ':') { tokens.push({ type: 'colon', value: ':', line }); i++; continue }
    if (ch === ',') { tokens.push({ type: 'comma', value: ',', line }); i++; continue }
    if (ch === '(') { tokens.push({ type: 'lparen', value: '(', line }); i++; continue }
    if (ch === ')') { tokens.push({ type: 'rparen', value: ')', line }); i++; continue }
    if (ch === '{') { tokens.push({ type: 'lbrace', value: '{', line }); i++; continue }
    if (ch === '}') { tokens.push({ type: 'rbrace', value: '}', line }); i++; continue }
    if (ch === '@') { tokens.push({ type: 'at', value: '@', line }); i++; continue }

    // Numbers (with optional unit suffix)
    if (isDigit(ch) || (ch === '.' && isDigit(input[i + 1] ?? ''))) {
      let num = ''
      while (i < input.length) {
        const c = input[i]!
        if (isDigit(c) || c === '.') { num += c; i++ } else break
      }
      let unit = ''
      while (i < input.length && UNIT_CHARS.test(input[i]!)) {
        unit += input[i]; i++
      }
      tokens.push({ type: 'number', value: num + unit, line })
      continue
    }

    // Identifiers and keywords
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = ''
      while (i < input.length && /[a-zA-Z0-9_-]/.test(input[i]!)) {
        ident += input[i]; i++
      }
      const lower = ident.toLowerCase()
      tokens.push({
        type: KEYWORDS.has(lower) ? 'keyword' : 'ident',
        value: lower === ident ? lower : ident,
        line,
      })
      continue
    }

    throw new ParseError('Unexpected character: ' + ch, line)
  }

  tokens.push({ type: 'eof', value: '', line })
  return tokens
}

class ParseError extends Error {
  constructor(message: string, readonly line: number) {
    super('Line ' + line + ': ' + message)
  }
}

// -- Parser ---------------------------------------------------

class Parser {
  private pos = 0

  constructor(private readonly tokens: ReadonlyArray<Token>) {}

  private peek(): Token { return this.tokens[this.pos]! }
  private advance(): Token { return this.tokens[this.pos++]! }
  private expect(type: TokenType): Token {
    const tok = this.peek()
    if (tok.type !== type) {
      throw new ParseError('Expected ' + type + ', got ' + tok.value, tok.line)
    }
    return this.advance()
  }
  private is(type: TokenType): boolean { return this.peek().type === type }
  private isKeyword(kw: string): boolean {
    return this.peek().type === 'keyword' && this.peek().value === kw
  }

  parse(): BoxDocument {
    const objects: BoxObject[] = []
    const morphisms: Relation[] = []
    const constraints: Constraint[] = []
    const breakpoints: Breakpoint[] = []

    while (!this.is('eof')) {
      if (this.isKeyword('box')) {
        objects.push(this.parseBox())
      } else if (this.isKeyword('where')) {
        constraints.push(this.parseConstraint())
      } else if (this.isKeyword('at')) {
        breakpoints.push(this.parseBreakpoint())
      } else if (this.is('ident')) {
        morphisms.push(this.parseRelation())
      } else {
        throw new ParseError('Unexpected token: ' + this.peek().value, this.peek().line)
      }
    }

    return { objects, morphisms, constraints, breakpoints }
  }

  private parseBox(): BoxObject {
    this.expectKeyword('box')
    const id = this.expect('ident').value

    let width: Length = { kind: 'auto' }
    let height: Length = { kind: 'auto' }
    let padding: Spacing = { kind: 'all', value: 0 }
    let margin: Spacing = { kind: 'all', value: 0 }
    let role: Role = 'container'

    if (this.is('lbrace')) {
      this.advance()
      while (!this.is('rbrace')) {
        const prop = this.expect('keyword').value
        this.expect('colon')
        switch (prop) {
          case 'size': {
            const [w, h] = this.parseSize()
            width = w; height = h
            break
          }
          case 'padding': padding = this.parseSpacing(); break
          case 'margin': margin = this.parseSpacing(); break
          case 'role': role = this.parseRole(); break
          default: throw new ParseError('Unknown property: ' + prop, this.peek().line)
        }
      }
      this.expect('rbrace')
    }

    return { id, width, height, padding, margin, role }
  }

  private parseSize(): [Length, Length] {
    const w = this.parseLength()
    if (this.is('ident') && this.peek().value === 'x') this.advance()
    const h = this.parseLength()
    return [w, h]
  }

  private parseLength(): Length {
    if (this.isKeyword('auto')) {
      this.advance()
      return { kind: 'auto' }
    }
    const tok = this.expect('number')
    const match = tok.value.match(/^([\d.]+)(.*)$/)!
    const value = parseFloat(match[1]!)
    const unit = match[2] || 'px'
    return { kind: unit as Length['kind'], value }
  }

  private parseSpacing(): Spacing {
    const first = parseFloat(this.expect('number').value)
    if (!this.is('number')) return { kind: 'all', value: first }
    const second = parseFloat(this.advance().value)
    if (!this.is('number')) return { kind: 'axis', vertical: first, horizontal: second }
    const third = parseFloat(this.advance().value)
    if (!this.is('number')) {
      throw new ParseError('Spacing expects 1, 2, or 4 values — got 3 (use "T R B L" for per-side)', this.peek().line)
    }
    const fourth = parseFloat(this.advance().value)
    return { kind: 'sides', top: first, right: second, bottom: third, left: fourth }
  }

  private parseRole(): Role {
    return this.expect('keyword').value as Role
  }

  private parseRelation(): Relation {
    const subject = this.expect('ident').value
    let morphism: Morphism

    if (this.is('arrow')) {
      this.advance()
      const dirTok = this.expect('keyword')
      const direction = parseDirection(dirTok.value)
      const object = this.expect('ident').value
      // Modifiers come after the object
      let gap = 0
      let wrap = false
      if (this.isKeyword('gap')) {
        this.advance()
        this.expect('colon')
        gap = parseFloat(this.expect('number').value)
      }
      if (this.isKeyword('wrap')) { this.advance(); wrap = true }
      morphism = { type: 'flow', direction, gap, wrap }
      return { subject, morphism, object }
    } else if (this.is('align')) {
      this.advance()
      const target = this.expect('keyword').value as AlignTarget
      const object = this.expect('ident').value
      morphism = { type: 'align', target }
      return { subject, morphism, object }
    } else if (this.is('attach')) {
      this.advance()
      const first = this.expect('keyword').value
      // Compound edge: "fill top", "fill left", etc.
      let edge: string = first
      if (first === 'fill' && this.peek().type === 'keyword') {
        const second = this.peek().value
        if (second === 'top' || second === 'bottom' || second === 'left' || second === 'right') {
          edge = first + '-' + second
          this.advance()
        }
      }
      // Attach is always implicit-parent. An explicit target after
      // the edge (`=> edge target`) is intentionally NOT supported:
      // it's syntactically ambiguous with the next statement's
      // leading ident (e.g. `content => fill` followed by `shell ->`
      // would wrongly consume `shell`). Use `>>` align for targeted
      // placement; attach pins to the nearest ancestor only.
      const object = '__parent__'
      morphism = { type: 'attach', edge: edge as Edge }
      return { subject, morphism, object }
    } else {
      throw new ParseError('Expected relation operator (->, >>, =>)', this.peek().line)
    }
  }

  private parseConstraint(): Constraint {
    this.expectKeyword('where')
    const boxId = this.expect('ident').value
    return { boxId, predicate: this.parsePredicate() }
  }

  private parsePredicate(): Predicate {
    if (this.isKeyword('never')) {
      this.advance()
      return { kind: 'never', violation: this.expect('keyword').value as 'overlap' | 'overflow' | 'clip' }
    }
    if (this.isKeyword('fits')) {
      this.advance()
      return { kind: 'fits', containerId: this.expect('ident').value }
    }
    // Range: min, max
    const min = parseFloat(this.expect('number').value)
    this.expect('comma')
    const max = parseFloat(this.expect('number').value)
    return { kind: 'range', min, max }
  }

  private parseBreakpoint(): Breakpoint {
    this.expectKeyword('at')
    const name = this.expect('ident').value
    this.expect('lparen')
    const width = parseFloat(this.expect('number').value)
    this.expect('rparen')
    this.expect('lbrace')

    const morphisms: Relation[] = []
    const boxOverrides: BoxObject[] = []
    while (!this.is('rbrace')) {
      if (this.isKeyword('box')) {
        boxOverrides.push(this.parseBox())
      } else if (this.is('ident')) {
        // Box override shorthand: `<id> { size: ... }` (no `box` keyword).
        // Distinguish from a relation by peeking ahead for a lbrace
        // before any relation operator (arrow/align/attach).
        if (this.peekIdentFollowedByBrace()) {
          boxOverrides.push(this.parseBoxOverride())
        } else {
          morphisms.push(this.parseRelation())
        }
      } else {
        throw new ParseError('Expected relation or box override in breakpoint, got ' + this.peek().value, this.peek().line)
      }
    }
    this.expect('rbrace')
    return { name, width, morphisms, boxOverrides }
  }

  /**
   * Box-override shorthand inside a breakpoint: `<id> { <props> }`.
   * Unlike `box <id> { ... }`, the keyword is omitted. Reads the id,
   * then delegates to the property-parsing loop shared with parseBox.
   */
  private parseBoxOverride(): BoxObject {
    const id = this.expect('ident').value

    let width: Length = { kind: 'auto' }
    let height: Length = { kind: 'auto' }
    let padding: Spacing = { kind: 'all', value: 0 }
    let margin: Spacing = { kind: 'all', value: 0 }
    let role: Role = 'container'

    this.expect('lbrace')
    while (!this.is('rbrace')) {
      const prop = this.expect('keyword').value
      this.expect('colon')
      switch (prop) {
        case 'size': { const [w, h] = this.parseSize(); width = w; height = h; break }
        case 'padding': padding = this.parseSpacing(); break
        case 'margin': margin = this.parseSpacing(); break
        case 'role': role = this.parseRole(); break
        default: throw new ParseError('Unknown property: ' + prop, this.peek().line)
      }
    }
    this.expect('rbrace')
    return { id, width, height, padding, margin, role }
  }

  /** Non-destructive: is the token after the current ident a block? */
  private peekIdentFollowedByBrace(): boolean {
    const next = this.tokens[this.pos + 1]
    return !!next && next.type === 'lbrace'
  }

  private expectKeyword(kw: string): void {
    if (!this.isKeyword(kw)) {
      throw new ParseError('Expected ' + kw + ', got ' + this.peek().value, this.peek().line)
    }
    this.advance()
  }
}

function parseDirection(s: string): Direction {
  if (s === 'right' || s === 'h') return 'right'
  if (s === 'down' || s === 'v') return 'down'
  if (s === 'left') return 'left'
  if (s === 'up') return 'up'
  throw new Error('Invalid direction: ' + s)
}

// -- Public API -----------------------------------------------

export function parse(input: string): BoxDocument {
  return new Parser(tokenize(input)).parse()
}

import { categorizeFile, fold } from '@box-system/ingest/browser'
import type { RepoTree, TreeEntry } from '@box-system/ingest/browser'
import type { Panel } from './landing.js'

function sampleTree(): RepoTree {
  const mkFile = (path: string, size = 240): TreeEntry => ({
    name: path.split('/').pop()!,
    path,
    relDir: path.includes('/') ? path.split('/').slice(0, -1).join('/') : '',
    kind: 'file',
    size,
    category: categorizeFile(path),
    children: [],
  })

  return {
    name: 'example-app',
    rootPath: '/tmp/example-app',
    tree: {
      name: 'example-app',
      path: '',
      relDir: '',
      kind: 'dir',
      size: 0,
      category: 'other',
      children: [
        { name: 'src', path: 'src', relDir: '', kind: 'dir', size: 0, category: 'other', children: [
          mkFile('src/index.ts', 1400),
          mkFile('src/router.ts', 980),
          mkFile('src/router.test.ts', 520),
          { name: 'components', path: 'src/components', relDir: 'src', kind: 'dir', size: 0, category: 'other', children: [
            mkFile('src/components/Button.tsx', 760),
            mkFile('src/components/Card.tsx', 1200),
            mkFile('src/components/Modal.tsx', 2100),
          ]},
          { name: 'utils', path: 'src/utils', relDir: 'src', kind: 'dir', size: 0, category: 'other', children: [
            mkFile('src/utils/format.ts', 340),
            mkFile('src/utils/format.test.ts', 280),
          ]},
        ]},
        { name: 'tests', path: 'tests', relDir: '', kind: 'dir', size: 0, category: 'other', children: [
          mkFile('tests/e2e/checkout.spec.ts', 3400),
        ]},
        { name: 'assets', path: 'assets', relDir: '', kind: 'dir', size: 0, category: 'other', children: [
          mkFile('assets/logo.png', 14000),
          mkFile('assets/hero.webp', 82000),
        ]},
        mkFile('README.md', 4200),
        mkFile('package.json', 1100),
        mkFile('tsconfig.json', 320),
        mkFile('.gitignore', 120),
        mkFile('Dockerfile', 480),
      ],
    },
    totalFiles: 16,
    totalDirs: 5,
  }
}

const CAT_COLORS: Record<string, string> = {
  code: '#2563eb', style: '#7c3aed', config: '#db2777',
  test: '#d97706', doc: '#059669', media: '#ea580c',
  data: '#0891b2', other: '#6b7280',
}

export const mountIngest: Panel = (el) => {
  const tree = sampleTree()

  const counts = new Map<string, number>()
  const files: TreeEntry[] = []
  const walk = (e: TreeEntry) => {
    if (e.kind === 'file') {
      files.push(e)
      counts.set(e.category, (counts.get(e.category) ?? 0) + 1)
    }
    e.children.forEach(walk)
  }
  walk(tree.tree)

  const folded = fold(tree)
  const ir = folded.ir

  el.innerHTML = `
    <div class="panel">
      <h1>Brownfield Ingest</h1>
      <p class="lead">Any git repo → resolve → walk → fold → emit. The <i>fold</i> is the arbitrarily-expandable seam.</p>

      <div class="grid cols-2">
        <div class="card">
          <h2>① categorize <span class="badge live"><span class="d"></span>live</span></h2>
          <p>Pure: file path → category. Precedence: exact name → test-infix → dir hint → extension.</p>
          <div style="margin-top:12px" class="kv">
            ${[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([cat, n]) => `
              <dt><span style="color:${CAT_COLORS[cat] ?? '#6b7280'}">●</span> ${cat}</dt>
              <dd>${n} files</dd>
            `).join('')}
          </div>
        </div>

        <div class="card">
          <h2>② fold <span class="badge live"><span class="d"></span>live</span></h2>
          <p>Pure: RepoTree → LayoutIR × CategoryMap. Same tree → byte-identical IR, every time.</p>
          <div style="margin-top:12px" class="kv">
            <dt>root</dt><dd>${ir.root.id}</dd>
            <dt>top-level</dt><dd>${ir.root.children.length} sections</dd>
            <dt>breakpoints</dt><dd>${ir.breakpoints.length} (${ir.breakpoints.map(b => b.name).join(', ') || 'none'})</dd>
            <dt>categories</dt><dd>${folded.categories.size} mapped</dd>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>③ resolve + walk + emit <span class="badge node"><span class="d"></span>CLI</span></h2>
        <p>Effectful (git clone, filesystem writes) — runs in node via the one-call API or the CLI:</p>
        <pre>npm install -g @box-system/ingest   # or: pnpm add -g @box-system/ingest

# one call — idempotent, shallow-cloned, content-hash cached
box-ingest https://github.com/you/your-repo

# options
box-ingest ./local-repo --functor tailwind --maxDepth 6</pre>
        <div class="row" style="margin-top:10px">
          <span class="badge">idempotent</span>
          <span class="badge">shallow clone</span>
          <span class="badge">content-hash cache</span>
          <span class="badge">deterministic walk</span>
        </div>
      </div>
    </div>
  `
}

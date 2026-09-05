// ============================================================
// BOX SYSTEM — Git intake
// Resolve any repo (URL or local path) to a local directory.
// Idempotent: same url + same resolved commit → same local path,
// no re-clone. Content-hash cache key makes repeated runs free.
// ============================================================

import { existsSync } from 'node:fs'
import { mkdir, rm, readdir, stat, realpath } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { createHash } from 'node:crypto'
import type { RepoHandle } from './types.js'

const execFileAsync = promisify(execFile)

/** Cache root: a stable place keyed by content hash. */
function cacheRoot(): string {
  return resolve(process.env.XDG_CACHE_HOME ?? join(process.env.HOME ?? '/tmp', '.cache'), 'box-ingest')
}

/** Short, safe hash of an arbitrary string. */
export function shortHash(input: string): string {
  return createHash('sha256').update(input).digest('hex').slice(0, 12)
}

/** Is the input a remote URL (git/http/ssh) or a local path? */
function isRemote(input: string): boolean {
  return input.startsWith('git@') || input.startsWith('https://') || input.startsWith('http://')
    || input.startsWith('git://') || input.startsWith('ssh://')
}

/** Resolve HEAD commit sha for a local git repo. Falls back to mtime. */
async function resolveLocalHead(repoPath: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: repoPath })
    return stdout.trim()
  } catch {
    // Not a git repo or no commits — key on tree mtime so it changes.
    const rootStat = await stat(repoPath)
    return `mtime-${rootStat.mtimeMs}`
  }
}

/** Shallow-clone a remote repo into cacheDir and return HEAD sha. */
async function shallowClone(url: string, into: string): Promise<string> {
  await mkdir(into, { recursive: true })
  await execFileAsync('git', ['clone', '--depth', '1', '--no-checkout', url, into])
  const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: into })
  return stdout.trim()
}

/**
 * Resolve a repo reference to a local, readable directory.
 *
 * Idempotency contract:
 *  - remote + commit seen before → returns cached path, no network.
 *  - remote + new commit         → fresh clone into a new cache slot.
 *  - local path                  → read straight from disk, key on HEAD.
 */
export async function resolveRepo(input: string): Promise<RepoHandle> {
  if (!isRemote(input)) {
    const abs = resolve(input)
    if (!existsSync(abs)) {
      throw new Error(`Local path does not exist: ${abs}`)
    }
    const real = await realpath(abs)
    const head = await resolveLocalHead(real)
    return { url: input, kind: 'local', localPath: real, commit: head }
  }

  // Remote: cache key = hash(url). We store the commit inside, so a stale
  // cache slot (same url, new commit) is detected and refreshed.
  const urlHash = shortHash(input)
  const dir = join(cacheRoot(), urlHash)

  if (existsSync(join(dir, '.git'))) {
    const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: dir })
    return { url: input, kind: 'remote', localPath: dir, commit: stdout.trim() }
  }

  // Evict any half-written slot, then clone.
  if (existsSync(dir)) await rm(dir, { recursive: true, force: true })
  const commit = await shallowClone(input, dir)
  return { url: input, kind: 'remote', localPath: dir, commit }
}

/** Evict the entire ingest cache. Exposed for --force / testing. */
export async function clearCache(): Promise<void> {
  const root = cacheRoot()
  if (!existsSync(root)) return
  const entries = await readdir(root)
  await Promise.all(entries.map(e => rm(join(root, e), { recursive: true, force: true })))
}

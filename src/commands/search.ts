import { resolveVaultPath } from '../core/vault.js';
import { buildWikiIndex } from '../core/wiki-index.js';
import { runCommand } from '../utils/exec.js';
import { pathExists } from '../utils/fs.js';
import { logger } from '../utils/logger.js';
import { readConfig } from '../core/config.js';

export interface SearchOptions {
  query: string;
  scene?: string;
  type?: string;
  engine?: 'ripgrep' | 'qmd' | 'hybrid';
  semantic?: boolean;
  json?: boolean;
  limit?: number;
  vault?: string;
}

export async function searchCommand(options: SearchOptions, cwd: string): Promise<void> {
  const vault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const config = await readConfig(vault);
  const engine = options.engine || config.search.defaultEngine;
  const limit = options.limit || 10;

  let results: SearchResult[] = [];

  if (engine === 'ripgrep' || engine === 'hybrid') {
    results = await searchRipgrep(options.query, vault, limit);
  }

  if (engine === 'qmd' || engine === 'hybrid') {
    const qmdResults = await searchQmd(options.query, config.search.qmdPath, limit);
    if (engine === 'hybrid') {
      results = mergeResults(results, qmdResults);
    } else {
      results = qmdResults;
    }
  }

  if (options.json) {
    console.log(JSON.stringify(results.slice(0, limit), null, 2));
  } else {
    for (const r of results.slice(0, limit)) {
      logger.info(`${r.path} — ${r.excerpt}`);
    }
  }
}

interface SearchResult {
  path: string;
  excerpt: string;
  score?: number;
}

async function searchRipgrep(query: string, vault: string, limit: number): Promise<SearchResult[]> {
  const wikiDir = `${vault}/wiki`;
  try {
    const { stdout } = await runCommand('rg', ['-i', '-n', '--max-count', '1', query, wikiDir]);
    const lines = stdout.split('\n').filter(Boolean).slice(0, limit);
    return lines.map(line => {
      const parts = line.split(':');
      const path = parts[0];
      const text = parts.slice(2).join(':').trim();
      return { path, excerpt: text.slice(0, 120) };
    });
  } catch {
    return [];
  }
}

async function searchQmd(query: string, qmdPath: string, limit: number): Promise<SearchResult[]> {
  logger.info('qmd search not yet fully integrated; install qmd for hybrid search');
  return [];
}

function mergeResults(a: SearchResult[], b: SearchResult[]): SearchResult[] {
  const map = new Map<string, SearchResult>();
  for (const r of a) map.set(r.path, { ...r, score: (r.score || 0) + 1 });
  for (const r of b) {
    const existing = map.get(r.path);
    if (existing) {
      existing.score = (existing.score || 0) + 1;
    } else {
      map.set(r.path, { ...r, score: 1 });
    }
  }
  return [...map.values()].sort((x, y) => (y.score || 0) - (x.score || 0));
}
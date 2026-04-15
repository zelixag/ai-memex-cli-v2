import type { WikiPage } from './wiki-index.js';

export interface ScoredPage {
  page: WikiPage;
  score: number;
}

export function scorePages(pages: WikiPage[], keywords: string[], max: number): ScoredPage[] {
  const scored = pages.map(page => {
    let score = 0;
    const tags = page.frontmatter.tags || [];
    const text = `${page.name} ${page.id} ${tags.join(' ')}`.toLowerCase();

    for (const kw of keywords) {
      const k = kw.toLowerCase();
      if (page.id === k) score += 10;
      if (page.name.toLowerCase().includes(k)) score += 5;
      if (tags.some(t => t.toLowerCase() === k)) score += 4;
      if (text.includes(k)) score += 1;
    }

    const updated = page.frontmatter.updated;
    if (updated) {
      const days = (Date.now() - new Date(updated).getTime()) / (1000 * 60 * 60 * 24);
      score += Math.max(0, 7 - days) * 0.5;
    }

    return { page, score };
  });

  return scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, max);
}

export async function extractKeywords(projectDir: string): Promise<string[]> {
  const { readFileUtf8, pathExists } = await import('../utils/fs.js');
  const keywords: string[] = [];

  const pkgPath = `${projectDir}/package.json`;
  if (await pathExists(pkgPath)) {
    try {
      const pkg = JSON.parse(await readFileUtf8(pkgPath));
      if (pkg.name) keywords.push(pkg.name);
      if (pkg.keywords) keywords.push(...pkg.keywords);
      if (pkg.dependencies) keywords.push(...Object.keys(pkg.dependencies));
    } catch {}
  }

  const readmePath = `${projectDir}/README.md`;
  if (await pathExists(readmePath)) {
    try {
      const readme = await readFileUtf8(readmePath);
      const firstLine = readme.split('\n')[0] || '';
      keywords.push(...firstLine.replace(/[#\-]/g, '').split(/\s+/).filter(Boolean));
    } catch {}
  }

  return [...new Set(keywords.map(k => k.toLowerCase()).filter(k => k.length > 2))];
}

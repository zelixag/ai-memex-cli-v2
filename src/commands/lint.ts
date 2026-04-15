import { resolveVaultPath } from '../core/vault.js';
import { buildWikiIndex } from '../core/wiki-index.js';
import { findOrphans, findBrokenLinks } from '../core/linker.js';
import { validateFrontmatter } from '../core/schema.js';
import { logger } from '../utils/logger.js';

export interface LintOptions {
  scene?: string;
  check?: string;
  json?: boolean;
  vault?: string;
}

export async function lintCommand(options: LintOptions, cwd: string): Promise<void> {
  const vault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const wikiDir = `${vault}/wiki`;
  const index = await buildWikiIndex(wikiDir);
  const checks = options.check ? options.check.split(',') : ['orphans', 'broken-links', 'missing-frontmatter'];

  interface LintReport {
  vault: string;
  checks: string[];
  issues: Record<string, unknown>[];
}

const report: LintReport = { vault, checks: [], issues: [] };

  if (checks.includes('orphans')) {
    report.checks.push('orphans');
    const orphans = findOrphans(index.pages);
    for (const p of orphans) {
      report.issues.push({ type: 'orphan', page: p.id, path: p.path });
    }
  }

  if (checks.includes('broken-links')) {
    report.checks.push('broken-links');
    const broken = findBrokenLinks(index.pages);
    for (const b of broken) {
      report.issues.push({ type: 'broken-link', source: b.source, target: b.target });
    }
  }

  if (checks.includes('missing-frontmatter')) {
    report.checks.push('missing-frontmatter');
    for (const p of index.pages) {
      const errors = validateFrontmatter(p.frontmatter);
      if (errors.length) {
        report.issues.push({ type: 'missing-frontmatter', page: p.id, errors });
      }
    }
  }

  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    logger.info(`Lint complete: ${report.issues.length} issues found`);
    for (const issue of report.issues) {
      logger.warn(JSON.stringify(issue));
    }
  }
}

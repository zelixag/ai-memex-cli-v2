import { resolveVaultPath } from '../core/vault.js';
import { buildWikiIndex } from '../core/wiki-index.js';
import { scorePages, extractKeywords } from '../core/globber.js';
import { writeFileUtf8, pathExists } from '../utils/fs.js';
import { logger } from '../utils/logger.js';
import { readConfig } from '../core/config.js';
import { cp } from 'node:fs/promises';
import { dirname } from 'node:path';

export interface GlobOptions {
  project: string;
  into?: string;
  keywords?: string;
  max?: number;
  vault?: string;
}

export async function globCommand(options: GlobOptions, cwd: string): Promise<void> {
  const globalVault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const projectDir = options.project;
  const localVault = options.into || `${projectDir}/.llmwiki/local`;
  const config = await readConfig(globalVault);

  const keywordList = options.keywords
    ? options.keywords.split(',').map(k => k.trim())
    : await extractKeywords(projectDir);

  const max = options.max || config.glob.maxPages;

  const wikiDir = `${globalVault}/wiki`;
  const index = await buildWikiIndex(wikiDir);
  const scored = scorePages(index.pages, keywordList, max);

  for (const { page } of scored) {
    const relativePath = page.path.replace(`${wikiDir}/`, '');
    const destPath = `${localVault}/wiki/${relativePath}`;
    await writeFileUtf8(destPath, ''); // ensure dir
    await cp(page.path, destPath, { force: true, preserveTimestamps: true });
  }

  logger.success(`Globbed ${scored.length} pages into ${localVault}/wiki`);
}
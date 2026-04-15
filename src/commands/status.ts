import { resolveVaultPath } from '../core/vault.js';
import { buildWikiIndex } from '../core/wiki-index.js';
import { findOrphans } from '../core/linker.js';
import { listMarkdownFiles } from '../utils/fs.js';
import { logger } from '../utils/logger.js';

export interface StatusOptions {
  vault?: string;
}

export async function statusCommand(options: StatusOptions, cwd: string): Promise<void> {
  const vault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const rawFiles = await listMarkdownFiles(`${vault}/raw`);
  const wikiIndex = await buildWikiIndex(`${vault}/wiki`);
  const orphans = findOrphans(wikiIndex.pages);

  logger.info(`Vault: ${vault}`);
  logger.info(`Raw files pending: ${rawFiles.length}`);
  logger.info(`Wiki pages: ${wikiIndex.pages.length}`);
  logger.info(`Orphan pages: ${orphans.length}`);
}

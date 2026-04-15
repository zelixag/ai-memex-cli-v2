import { resolve } from 'node:path';
import { writeFileUtf8 } from '../utils/fs.js';
import { logger } from '../utils/logger.js';
import { readFileUtf8 } from '../utils/fs.js';
import { pathExists } from '../utils/fs.js';

const SCENES = ['personal', 'research', 'reading', 'team'];
const TYPES = ['entities', 'concepts', 'sources', 'summaries'];

export interface InitOptions {
  scope: 'global' | 'local';
  scene?: string;
  path?: string;
}

export async function initCommand(options: InitOptions, cwd: string): Promise<void> {
  const basePath = options.path ? resolve(cwd, options.path) : cwd;
  const vaultPath = options.scope === 'global'
    ? `${basePath}/.llmwiki/global`
    : `${basePath}/.llmwiki/local`;

  // Create directories
  for (const scene of SCENES) {
    for (const type of TYPES) {
      await writeFileUtf8(`${vaultPath}/wiki/${scene}/${type}/.gitkeep`, '');
    }
    await writeFileUtf8(`${vaultPath}/raw/${scene}/.gitkeep`, '');
  }

  // AGENTS.md
  const agentsTemplate = await loadTemplate('AGENTS.md');
  await writeFileUtf8(`${vaultPath}/AGENTS.md`, agentsTemplate);

  // index.md
  await writeFileUtf8(`${vaultPath}/index.md`, `# LLM Wiki Index\n\n> Last updated: ${new Date().toISOString().split('T')[0]}\n`);

  // log.md
  await writeFileUtf8(`${vaultPath}/log.md`, `# LLM Wiki Log\n`);

  logger.success(`Initialized ${options.scope} vault at ${vaultPath}`);
}

async function loadTemplate(name: string): Promise<string> {
  const importMetaUrl = typeof import.meta.url !== 'undefined' ? import.meta.url : '';
  const { fileURLToPath } = await import('node:url');
  const { dirname } = await import('node:path');
  const templateDir = importMetaUrl
    ? dirname(fileURLToPath(importMetaUrl)) + '/../../templates'
    : './templates';
  const path = `${templateDir}/${name}`;
  if (await pathExists(path)) {
    return readFileUtf8(path);
  }
  return '';
}
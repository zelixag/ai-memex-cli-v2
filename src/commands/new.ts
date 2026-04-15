import { resolveVaultPath } from '../core/vault.js';
import { writeFileUtf8, readFileUtf8, pathExists } from '../utils/fs.js';
import { logger } from '../utils/logger.js';
import type { WikiType, WikiScene } from '../core/schema.js';

export interface NewOptions {
  type: WikiType;
  name: string;
  scene: WikiScene;
  tags?: string[];
  vault?: string;
}

export async function newCommand(options: NewOptions, cwd: string): Promise<void> {
  const vault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const id = toKebabCase(options.name);
  const filePath = `${vault}/wiki/${options.scene}/${options.type}s/${id}.md`;

  if (await pathExists(filePath)) {
    logger.warn(`Page already exists: ${filePath}`);
    return;
  }

  const template = await loadTemplate(`${options.type}.md`);
  const date = new Date().toISOString().split('T')[0];
  const content = template
    .replace(/\{\{name\}\}/g, options.name)
    .replace(/\{\{scene\}\}/g, options.scene)
    .replace(/\{\{date\}\}/g, date);

  await writeFileUtf8(filePath, content);
  logger.success(`Created ${filePath}`);
}

function toKebabCase(str: string): string {
  return str
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase()
    .replace(/[^a-z0-9\-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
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
  return `---\nname: \ntype: \nscene: \n---\n`;
}

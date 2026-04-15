import { resolve } from 'node:path';
import { readdir } from 'node:fs/promises';
import { resolveVaultPath } from '../core/vault.js';
import { parseIncludes, resolveIncludePaths } from '../core/injector.js';
import { readFileUtf8, pathExists } from '../utils/fs.js';
import { logger } from '../utils/logger.js';

export interface InjectOptions {
  task?: string;
  keywords?: string;
  format?: 'md' | 'json';
  maxTokens?: number;
  vault?: string;
}

export async function injectCommand(options: InjectOptions, cwd: string): Promise<void> {
  const vault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const isLocal = vault.endsWith('/.llmwiki/local');
  const agentsMdPath = isLocal ? `${vault}/AGENTS.md` : `${vault}/AGENTS.md`;

  if (!(await pathExists(agentsMdPath))) {
    logger.error(`No AGENTS.md found at ${agentsMdPath}`);
    return;
  }

  const agentsContent = await readFileUtf8(agentsMdPath);
  const includes = parseIncludes(agentsContent);
  const resolved = resolveIncludePaths(includes, vault);

  const files: string[] = [];
  for (const p of resolved) {
    if (p.includes('*')) {
      const matches = await globMatch(p);
      files.push(...matches);
    } else if (await pathExists(p)) {
      files.push(p);
    }
  }

  const uniqueFiles = [...new Set(files)];
  const contents = await Promise.all(
    uniqueFiles.map(async path => {
      const content = await readFileUtf8(path);
      return { path, content };
    })
  );

  if (options.format === 'json') {
    console.log(JSON.stringify(contents, null, 2));
  } else {
    for (const c of contents) {
      console.log(`\n<!-- BEGIN ${c.path} -->\n`);
      console.log(c.content);
      console.log(`\n<!-- END ${c.path} -->\n`);
    }
  }
}

async function globMatch(pattern: string): Promise<string[]> {
  const { dirname: pathDirname, basename: pathBasename } = await import('node:path');
  const dir = pathDirname(pattern);
  const re = new RegExp('^' + pathBasename(pattern).replace(/\*/g, '.*') + '$');
  const entries = await readdir(dir, { withFileTypes: true });
  return entries
    .filter(e => e.isFile() && re.test(e.name))
    .map(e => `${dir}/${e.name}`.replace(/\\/g, '/'));
}

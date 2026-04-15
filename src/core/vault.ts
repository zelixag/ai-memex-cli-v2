import { pathExists } from '../utils/fs.js';
import { resolve, dirname } from 'node:path';
import { homedir } from 'node:os';

export interface ResolveOptions {
  explicitPath?: string;
}

export async function resolveVaultPath(options: ResolveOptions, cwd: string): Promise<string> {
  if (options.explicitPath) {
    return normalizePath(resolve(cwd, options.explicitPath));
  }

  let current = normalizePath(cwd);
  const root = current[0] === '/' ? '/' : current.split('/')[0] || '/';

  while (current !== root && current !== '') {
    const localVault = `${current}/.llmwiki/local`;
    if (await pathExists(localVault)) {
      return localVault;
    }
    const globalVault = `${current}/.llmwiki/global`;
    if (await pathExists(globalVault)) {
      return globalVault;
    }
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }

  return normalizePath(`${homedir()}/.llmwiki/global`);
}

function normalizePath(p: string): string {
  return p.replace(/\\/g, '/');
}
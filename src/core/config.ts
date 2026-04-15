import { pathExists, readFileUtf8, writeFileUtf8 } from '../utils/fs.js';

export interface MemexConfig {
  version: string;
  vault: {
    global: string;
  };
  search: {
    defaultEngine: 'ripgrep' | 'qmd' | 'hybrid';
    qmdPath: string;
  };
  distill: {
    agentCommand: string;
    promptPath: string | null;
  };
  ingest: {
    agentCommand: string;
    autoLog: boolean;
  };
  glob: {
    maxPages: number;
    mode: 'copy' | 'link';
  };
  hooks: {
    installed: string[];
  };
}

export const DEFAULT_CONFIG: MemexConfig = {
  version: '1',
  vault: {
    global: '~/.llmwiki/global',
  },
  search: {
    defaultEngine: 'ripgrep',
    qmdPath: 'qmd',
  },
  distill: {
    agentCommand: 'claude -p',
    promptPath: null,
  },
  ingest: {
    agentCommand: 'claude -p',
    autoLog: true,
  },
  glob: {
    maxPages: 30,
    mode: 'copy',
  },
  hooks: {
    installed: [],
  },
};

export async function readConfig(vaultPath: string): Promise<MemexConfig> {
  const configPath = `${vaultPath}/.llmwiki/config.json`;
  if (!(await pathExists(configPath))) {
    return DEFAULT_CONFIG;
  }
  const raw = await readFileUtf8(configPath);
  return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
}

export async function writeConfig(vaultPath: string, config: Partial<MemexConfig>): Promise<void> {
  const configPath = `${vaultPath}/.llmwiki/config.json`;
  const existing = await readConfig(vaultPath);
  const merged = { ...existing, ...config };
  await writeFileUtf8(configPath, JSON.stringify(merged, null, 2));
}
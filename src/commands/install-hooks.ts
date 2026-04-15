import { homedir } from 'node:os';
import { writeFileUtf8, readFileUtf8, pathExists } from '../utils/fs.js';
import { logger } from '../utils/logger.js';

export interface InstallHooksOptions {
  agent?: string;
  events?: string;
  dryRun?: boolean;
}

export async function installHooksCommand(options: InstallHooksOptions, cwd: string): Promise<void> {
  const agent = options.agent || 'claude-code';
  if (agent !== 'claude-code') {
    logger.error(`Only claude-code hooks are supported in MVP`);
    return;
  }

  const settingsPath = `${homedir()}/.claude/settings.json`;
  let settings: Record<string, unknown> = {};
  if (await pathExists(settingsPath)) {
    try {
      settings = JSON.parse(await readFileUtf8(settingsPath));
    } catch {
      settings = {};
    }
  }

  const hooks = (settings.hooks as Record<string, string> | undefined) || {};
  const events = options.events ? options.events.split(',') : ['sessionstart', 'sessionend'];

  if (events.includes('sessionstart')) {
    hooks['SessionStart'] = 'memex glob --project .';
  }
  if (events.includes('sessionend')) {
    hooks['SessionEnd'] = 'memex distill ~/.claude/sessions/last-session.jsonl';
  }

  const next = { ...settings, hooks };

  if (options.dryRun) {
    console.log(JSON.stringify(next, null, 2));
    return;
  }

  await writeFileUtf8(settingsPath, JSON.stringify(next, null, 2));
  logger.success(`Installed hooks to ${settingsPath}`);
}
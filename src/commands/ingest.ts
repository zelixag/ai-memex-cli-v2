import { resolveVaultPath } from '../core/vault.js';
import { readFileUtf8, pathExists, listMarkdownFiles } from '../utils/fs.js';
import { logger } from '../utils/logger.js';
import { runCommand } from '../utils/exec.js';
import { readConfig } from '../core/config.js';

export interface IngestOptions {
  target: string;
  noLlm?: boolean;
  dryRun?: boolean;
  vault?: string;
}

export async function ingestCommand(options: IngestOptions, cwd: string): Promise<void> {
  const vault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const config = await readConfig(vault);
  const agentsMd = `${vault}/AGENTS.md`;

  if (!(await pathExists(agentsMd))) {
    logger.error(`No AGENTS.md found at ${vault}`);
    return;
  }

  const files = options.target === '--all'
    ? (await listMarkdownFiles(`${vault}/raw`)).sort()
    : [options.target];

  for (const file of files) {
    const rawPath = file.startsWith('/') ? file : `${vault}/raw/${file}`;
    if (!(await pathExists(rawPath))) {
      logger.error(`Raw file not found: ${rawPath}`);
      continue;
    }

    const rawContent = await readFileUtf8(rawPath);
    const prompt = `You are a wiki maintainer. The vault is at ${vault}.\nRead AGENTS.md for the schema.\nNow ingest this raw source file: ${rawPath}\n\nFile contents:\n---\n${rawContent}\n---\n\nYou may use the memex CLI commands (search, new, log) as needed. Do not return explanations. Just do the work silently.`;

    if (options.dryRun) {
      logger.info(`Dry run ingest for ${rawPath}`);
      console.log(prompt.slice(0, 500) + '...');
      continue;
    }

    if (options.noLlm) {
      logger.error('Ingest requires an LLM agent. Use without --no-llm, or run the agent manually.');
      continue;
    }

    try {
      const [cmd, ...args] = config.ingest.agentCommand.split(' ');
      await runCommand(cmd, [...args, prompt], { cwd: vault });
      logger.success(`Ingested ${rawPath}`);
    } catch (e) {
      logger.error(`Ingest failed for ${rawPath}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

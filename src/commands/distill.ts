import { resolveVaultPath } from '../core/vault.js';
import { readFileUtf8, writeFileUtf8, pathExists } from '../utils/fs.js';
import { logger } from '../utils/logger.js';
import { parseJsonlLines, mechanicalExtract, buildDistillPrompt } from '../core/distiller.js';
import { runCommand } from '../utils/exec.js';
import { readConfig } from '../core/config.js';
import { basename } from 'node:path';

export interface DistillOptions {
  input: string;
  out?: string;
  noLlm?: boolean;
  vault?: string;
}

export async function distillCommand(options: DistillOptions, cwd: string): Promise<void> {
  const vault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const config = await readConfig(vault);
  const raw = await readFileUtf8(options.input);
  const lines = parseJsonlLines(raw);

  let output: string;
  if (options.noLlm) {
    output = mechanicalExtract(lines);
  } else {
    const mechanical = mechanicalExtract(lines);
    const prompt = buildDistillPrompt(mechanical);
    try {
      const { stdout } = await runCommand(config.distill.agentCommand.split(' ')[0], [
        ...config.distill.agentCommand.split(' ').slice(1),
        prompt,
      ]);
      output = stdout;
    } catch (e) {
      logger.error(`Failed to run distill agent: ${e instanceof Error ? e.message : String(e)}`);
      logger.info('Falling back to mechanical extraction. Install Claude Code CLI for LLM distillation.');
      output = mechanical;
    }
  }

  const date = new Date().toISOString().split('T')[0];
  const outPath = options.out || `${vault}/raw/sessions/session-${date}-${basename(options.input, '.jsonl')}.md`;
  await writeFileUtf8(outPath, output);
  logger.success(`Distilled to ${outPath}`);
}
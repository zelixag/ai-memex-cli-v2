import { resolveVaultPath } from '../core/vault.js';
import { logger } from '../utils/logger.js';
import { ingestCommand } from './ingest.js';
import { watch } from 'chokidar';

export interface WatchOptions {
  path?: string;
  daemon?: boolean;
  vault?: string;
}

export async function watchCommand(options: WatchOptions, cwd: string): Promise<void> {
  const vault = await resolveVaultPath({ explicitPath: options.vault }, cwd);
  const rawPath = options.path || `${vault}/raw`;

  logger.info(`Watching ${rawPath} for new markdown files...`);

  const watcher = watch(`${rawPath}/**/*.md`, {
    ignored: /(^|[\/\\])\../,
    persistent: true,
    ignoreInitial: true,
  });

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const pendingFiles = new Set<string>();

  watcher.on('add', (filePath) => {
    pendingFiles.add(filePath);
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      for (const file of pendingFiles) {
        await ingestCommand({ target: file, vault }, cwd);
      }
      pendingFiles.clear();
    }, 500);
  });

  if (!options.daemon) {
    process.on('SIGINT', () => {
      watcher.close().then(() => process.exit(0));
    });
  }
}

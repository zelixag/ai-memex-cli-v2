#!/usr/bin/env node
import { cac } from 'cac';
import { initCommand } from './commands/init.js';
import { distillCommand } from './commands/distill.js';
import { ingestCommand } from './commands/ingest.js';
import { watchCommand } from './commands/watch.js';
import { globCommand } from './commands/glob.js';
import { injectCommand } from './commands/inject.js';
import { lintCommand } from './commands/lint.js';
import { searchCommand } from './commands/search.js';
import { newCommand } from './commands/new.js';
import { logCommand } from './commands/log.js';
import { installHooksCommand } from './commands/install-hooks.js';
import { statusCommand } from './commands/status.js';
import { linkCheckCommand } from './commands/link-check.js';

const cli = cac('memex');

cli.command('init [path]', 'Initialize a vault')
  .option('--scope <scope>', 'global or local', { default: 'global' })
  .option('--scene <scene>', 'Comma-separated scenes')
  .action(async (path, options) => {
    await initCommand({ scope: options.scope, scene: options.scene, path }, process.cwd());
  });

cli.command('distill <input>', 'Distill session JSONL to raw markdown')
  .option('--out <out>', 'Output path')
  .option('--no-llm', 'Use mechanical extraction only')
  .option('--vault <vault>', 'Vault path')
  .action(async (input, options) => {
    await distillCommand({ input, out: options.out, noLlm: options.noLlm, vault: options.vault }, process.cwd());
  });

cli.command('ingest <target>', 'Ingest a raw file into wiki')
  .option('--no-llm', 'Skip LLM agent (will fail)')
  .option('--dry-run', 'Print prompt only')
  .option('--vault <vault>', 'Vault path')
  .action(async (target, options) => {
    await ingestCommand({ target, noLlm: options.noLlm, dryRun: options.dryRun, vault: options.vault }, process.cwd());
  });

cli.command('watch', 'Watch raw/ for changes and auto-ingest')
  .option('--path <path>', 'Path to watch')
  .option('--daemon', 'Run as background process')
  .option('--vault <vault>', 'Vault path')
  .action(async (options) => {
    await watchCommand({ path: options.path, daemon: options.daemon, vault: options.vault }, process.cwd());
  });

cli.command('glob', 'Project relevant wiki pages into local vault')
  .option('--project <project>', 'Project directory', { default: process.cwd() })
  .option('--into <into>', 'Local vault destination')
  .option('--keywords <keywords>', 'Comma-separated keywords')
  .option('--max <max>', 'Max pages', { default: 30 })
  .option('--vault <vault>', 'Global vault path')
  .action(async (options) => {
    await globCommand({ project: options.project, into: options.into, keywords: options.keywords, max: Number(options.max), vault: options.vault }, process.cwd());
  });

cli.command('inject', 'Output wiki context for agent consumption')
  .option('--task <task>', 'Task description')
  .option('--keywords <keywords>', 'Comma-separated keywords')
  .option('--format <format>', 'md or json', { default: 'md' })
  .option('--max-tokens <max>', 'Token limit')
  .option('--vault <vault>', 'Vault path')
  .action(async (options) => {
    await injectCommand({ task: options.task, keywords: options.keywords, format: options.format, maxTokens: options.maxTokens, vault: options.vault }, process.cwd());
  });

cli.command('lint', 'Health-check the wiki')
  .option('--scene <scene>', 'Filter by scene')
  .option('--check <check>', 'Comma-separated checks')
  .option('--json', 'Output JSON')
  .option('--vault <vault>', 'Vault path')
  .action(async (options) => {
    await lintCommand({ scene: options.scene, check: options.check, json: options.json, vault: options.vault }, process.cwd());
  });

cli.command('search <query>', 'Search wiki pages')
  .option('--scene <scene>', 'Filter by scene')
  .option('--type <type>', 'Filter by type')
  .option('--engine <engine>', 'ripgrep, qmd, or hybrid')
  .option('--semantic', 'Use semantic search')
  .option('--json', 'Output JSON')
  .option('--limit <limit>', 'Result limit', { default: 10 })
  .option('--vault <vault>', 'Vault path')
  .action(async (query, options) => {
    await searchCommand({ query, scene: options.scene, type: options.type, engine: options.engine, semantic: options.semantic, json: options.json, limit: Number(options.limit), vault: options.vault }, process.cwd());
  });

cli.command('new <type> <name>', 'Scaffold a new wiki page')
  .option('--scene <scene>', 'Scene', { default: 'research' })
  .option('--tags <tags>', 'Comma-separated tags')
  .option('--vault <vault>', 'Vault path')
  .action(async (type, name, options) => {
    await newCommand({ type, name, scene: options.scene, tags: options.tags?.split(','), vault: options.vault }, process.cwd());
  });

cli.command('log <action>', 'Append an entry to log.md')
  .option('--target <target>', 'Target page')
  .option('--note <note>', 'Note text')
  .option('--vault <vault>', 'Vault path')
  .action(async (action, options) => {
    await logCommand({ action, target: options.target, note: options.note, vault: options.vault }, process.cwd());
  });

cli.command('install-hooks', 'Install agent hooks')
  .option('--agent <agent>', 'Agent type', { default: 'claude-code' })
  .option('--events <events>', 'Comma-separated events')
  .option('--dry-run', 'Print without writing')
  .action(async (options) => {
    await installHooksCommand({ agent: options.agent, events: options.events, dryRun: options.dryRun }, process.cwd());
  });

cli.command('status', 'Show vault overview')
  .option('--vault <vault>', 'Vault path')
  .action(async (options) => {
    await statusCommand({ vault: options.vault }, process.cwd());
  });

cli.command('link-check', 'Validate wiki links')
  .option('--fix', 'Suggest fixes')
  .option('--vault <vault>', 'Vault path')
  .action(async (options) => {
    await linkCheckCommand({ fix: options.fix, vault: options.vault }, process.cwd());
  });

cli.help();
cli.parse();

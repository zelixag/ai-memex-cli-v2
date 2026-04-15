import { mkdir, readFile, writeFile, access, readdir, stat } from 'node:fs/promises';
import { dirname } from 'node:path';

export async function readFileUtf8(path: string): Promise<string> {
  return readFile(path, 'utf-8');
}

export async function writeFileUtf8(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, 'utf-8');
}

export async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function listMarkdownFiles(dir: string): Promise<string[]> {
  if (!(await pathExists(dir))) return [];
  const entries = await readdir(dir, { withFileTypes: true, recursive: true });
  return entries
    .filter(e => e.isFile() && e.name.endsWith('.md'))
    .map(e => e.path ? `${e.path}/${e.name}` : `${dir}/${e.name}`)
    .map(p => p.replace(/\\/g, '/'));
}

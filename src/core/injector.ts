import { resolve, isAbsolute } from 'node:path';
import { posix } from 'node:path';

export function parseIncludes(content: string): string[] {
  const regex = /^##\s*@include\s+(.+)$/gm;
  const includes: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    includes.push(match[1].trim());
  }
  return includes;
}

export function resolveIncludePaths(includes: string[], agentsMdDir: string): string[] {
  const isUnixAgentsDir = agentsMdDir.startsWith('/');
  return includes.map(inc => {
    if (isAbsolute(inc)) return inc;
    if (isUnixAgentsDir) {
      // Use posix path operations to preserve Unix-style paths
      const normalizedDir = agentsMdDir.replace(/\\/g, '/');
      return posix.resolve(normalizedDir, inc);
    }
    return resolve(agentsMdDir, inc).replace(/\\/g, '/');
  });
}
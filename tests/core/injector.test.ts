import { describe, it, expect } from 'vitest';
import { parseIncludes, resolveIncludePaths } from '../../src/core/injector.js';

describe('injector', () => {
  it('parses @include lines', () => {
    const md = '## @include ./wiki/foo.md\n## @include ../global/wiki/bar.md\n';
    const includes = parseIncludes(md);
    expect(includes).toEqual(['./wiki/foo.md', '../global/wiki/bar.md']);
  });

  it('resolves relative paths from AGENTS.md directory', () => {
    const paths = resolveIncludePaths(['./wiki/*.md'], '/project/.llmwiki/local');
    expect(paths[0]).toBe('/project/.llmwiki/local/wiki/*.md');
  });
});
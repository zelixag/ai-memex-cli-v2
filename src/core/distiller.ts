export interface JsonlLine {
  role?: string;
  content?: string;
  type?: string;
}

export function parseJsonlLines(raw: string): JsonlLine[] {
  const lines: JsonlLine[] = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed) as JsonlLine;
      lines.push(obj);
    } catch {
      // skip malformed lines
    }
  }
  return lines;
}

export function mechanicalExtract(lines: JsonlLine[]): string {
  const parts: string[] = [];
  for (const line of lines) {
    if (!line.content) continue;
    if (line.role === 'user' || line.role === 'assistant') {
      parts.push(`## ${line.role}\n\n${line.content}`);
    }
  }
  return parts.join('\n\n---\n\n');
}

export function buildDistillPrompt(rawMarkdown: string): string {
  return `Compress the following conversation into a concise markdown summary suitable for a knowledge base. Preserve key decisions, insights, and conclusions. Remove tangents and debugging steps. Output only markdown content without explanations.\n\n${rawMarkdown}`;
}

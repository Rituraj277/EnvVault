export type ImportEntry = { name: string; value: string };

/** Intentionally limited dotenv subset: no expansion, execution or multiline input. */
export function parseDotenv(input: string): ImportEntry[] {
  if (new TextEncoder().encode(input).length > 96 * 1024) throw new Error('Input exceeds 96 KiB.');
  const entries: ImportEntry[] = [];
  const seen = new Set<string>();
  for (const [index, original] of input.replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
    const line = original.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]{0,127})\s*=\s*(.*)$/.exec(line);
    const fail = () => new Error(`Invalid assignment on line ${index+1}.`);
    if (!match) throw fail();
    const name = match[1]!;
    const raw = match[2]!;
    let value: string;
    if (raw.startsWith('"')) {
      const quoted = /^"(?:[^"\\]|\\["\\nrt])*"\s*(?:#.*)?$/.exec(raw);
      if (!quoted) throw fail();
      const literal = /^"(?:[^"\\]|\\["\\nrt])*"/.exec(raw)![0];
      try { value = JSON.parse(literal) as string; } catch { throw fail(); }
    } else if (raw.startsWith("'")) {
      const quoted = /^'([^']*)'\s*(?:#.*)?$/.exec(raw);
      if (!quoted) throw fail(); value=quoted[1]!;
    } else { value=raw.replace(/\s+#.*$/, '').trimEnd(); }
    if (seen.has(name)) throw new Error(`Duplicate variable on line ${index+1}.`);
    if (value.includes('\u0000') || new TextEncoder().encode(value).length > 16384) throw fail();
    seen.add(name);entries.push({name,value});
    if(entries.length>100) throw new Error('Import supports at most 100 variables at a time.');
  }
  if (!entries.length) throw new Error('No variables found.');
  return entries;
}

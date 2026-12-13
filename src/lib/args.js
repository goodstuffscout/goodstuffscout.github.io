/** Tiny argv parser: `--top 5 --dry-run` plus bare positionals. */
export function parseArgs(argv) {
  const options = {};
  const positionals = [];

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        options[key] = next;
        i++;
      } else {
        options[key] = true;
      }
    } else {
      positionals.push(token);
    }
  }
  return { options, positionals };
}

export function numericOption(options, key, fallback) {
  if (options[key] === undefined) return fallback;
  const n = Number(options[key]);
  return Number.isFinite(n) ? n : fallback;
}

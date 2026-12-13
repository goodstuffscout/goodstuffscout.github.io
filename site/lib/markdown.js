export const escapeHtml = (text) =>
  String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Inline markdown: code, bold, italic, links. Input is escaped first. */
export function inline(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2">$1</a>');
}

/**
 * A deliberately small block parser. It supports exactly what the content uses:
 * headings, paragraphs, lists, blockquotes, and {{shortcode:value}} blocks.
 * Unknown syntax degrades to a paragraph rather than silently disappearing.
 */
export function renderMarkdown(source, shortcodes = {}) {
  const lines = String(source).replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let paragraph = [];
  let list = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      out.push(`<p>${inline(paragraph.join(' '))}</p>`);
      paragraph = [];
    }
  };
  const flushList = () => {
    if (list) {
      out.push(`<${list.type}>${list.items.map((i) => `<li>${inline(i)}</li>`).join('')}</${list.type}>`);
      list = null;
    }
  };
  const flush = () => {
    flushParagraph();
    flushList();
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }

    const shortcode = line.match(/^\{\{(\w+):([^}]+)\}\}$/);
    if (shortcode) {
      flush();
      const handler = shortcodes[shortcode[1]];
      if (!handler) throw new Error(`unknown shortcode "${shortcode[1]}"`);
      out.push(handler(shortcode[2].trim()));
      continue;
    }

    let match = line.match(/^###\s+(.*)$/);
    if (match) {
      flush();
      out.push(`<h3>${inline(match[1])}</h3>`);
      continue;
    }

    match = line.match(/^##\s+(.*)$/);
    if (match) {
      flush();
      out.push(`<h2>${inline(match[1])}</h2>`);
      continue;
    }

    match = line.match(/^>\s?(.*)$/);
    if (match) {
      flush();
      out.push(`<blockquote>${inline(match[1])}</blockquote>`);
      continue;
    }

    match = line.match(/^[-*]\s+(.*)$/);
    if (match) {
      flushParagraph();
      if (!list || list.type !== 'ul') {
        flushList();
        list = { type: 'ul', items: [] };
      }
      list.items.push(match[1]);
      continue;
    }

    match = line.match(/^\d+\.\s+(.*)$/);
    if (match) {
      flushParagraph();
      if (!list || list.type !== 'ol') {
        flushList();
        list = { type: 'ol', items: [] };
      }
      list.items.push(match[1]);
      continue;
    }

    flushList();
    paragraph.push(line.trim());
  }

  flush();
  return out.join('\n');
}

export function parseFrontmatter(source) {
  const match = String(source).match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { data: {}, body: source };

  const data = {};
  for (const line of match[1].split('\n')) {
    const at = line.indexOf(':');
    if (at === -1) continue;
    const key = line.slice(0, at).trim();
    let value = line.slice(at + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (key) data[key] = value;
  }

  return { data, body: source.slice(match[0].length) };
}

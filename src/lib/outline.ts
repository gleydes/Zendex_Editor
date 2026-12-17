import type { LanguageId } from './languages';

/**
 * Sumário automático (Fase 3): títulos do documento Markdown/LaTeX
 * com a linha onde estão, para navegar editor e preview clicando.
 */

export interface OutlineItem {
  level: number;
  title: string;
  /** Linha 1-based no documento. */
  line: number;
}

function cleanMarkdownTitle(raw: string): string {
  return raw
    .replace(/\s+#+\s*$/, '')
    .replace(/[*_`~]/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .trim();
}

export function markdownOutline(content: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  const lines = content.split('\n');
  let inFence = false;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const atx = line.match(/^(#{1,6})\s+(.+)$/);
    if (atx) {
      const title = cleanMarkdownTitle(atx[2]);
      if (title) items.push({ level: atx[1].length, title, line: i + 1 });
      continue;
    }
    // Título sublinhado (setext): texto + === ou --- na linha seguinte.
    const next = lines[i + 1] ?? '';
    if (line.trim() && /^(=+|-+)\s*$/.test(next)) {
      items.push({
        level: next.trim().startsWith('=') ? 1 : 2,
        title: cleanMarkdownTitle(line),
        line: i + 1,
      });
      i += 1;
    }
  }
  return items;
}

const LATEX_LEVELS: Record<string, number> = {
  part: 1,
  chapter: 1,
  section: 2,
  subsection: 3,
  subsubsection: 4,
  paragraph: 5,
};

export function latexOutline(content: string): OutlineItem[] {
  const items: OutlineItem[] = [];
  const lines = content.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const match = lines[i].match(
      /\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\{([^}]*)\}/,
    );
    if (match && match[2].trim()) {
      items.push({
        level: LATEX_LEVELS[match[1]],
        title: match[2].replace(/\\[a-zA-Z]+/g, '').trim(),
        line: i + 1,
      });
    }
  }
  return items;
}

export function documentOutline(
  language: LanguageId,
  content: string,
): OutlineItem[] {
  if (language === 'markdown') return markdownOutline(content);
  if (language === 'latex') return latexOutline(content);
  return [];
}

import DOMPurify from 'dompurify';
import { Marked } from 'marked';
import { renderLatexDocument } from './latex';

/**
 * Renderização do documento (Markdown ou LaTeX) para HTML seguro.
 *
 * Todo HTML gerado passa pelo DOMPurify antes de chegar ao
 * `dangerouslySetInnerHTML` do preview/PDF: abrir um .md/.tex de
 * terceiro não pode executar script na página. O KaTeX roda com
 * `trust: false` (sem \href/\includegraphics/\htmlClass etc.).
 *
 * O KaTeX é injetado por quem chama (carregado sob demanda via
 * dynamic import no DocumentContent), para documento sem fórmula
 * não pagar o custo do chunk. Sem KaTeX, as fórmulas aparecem como
 * texto-fonte até o chunk chegar.
 */

export type DocumentMode = 'markdown' | 'latex';

/** Highlight de bloco de código (highlight.js carregado sob demanda). */
export interface CodeHighlighter {
  highlight(
    code: string,
    options: { language: string; ignoreIllegals?: boolean },
  ): { value: string };
  getLanguage(name: string): unknown;
}

export interface KatexLike {
  renderToString(
    tex: string,
    options: {
      displayMode?: boolean;
      throwOnError?: boolean;
      trust?: boolean;
      macros?: Record<string, string>;
    },
  ): string;
}

/* --- Sanitização ---------------------------------------------------- */

// Propriedades de estilo que o KaTeX usa para dimensionar/posicionar
// os glifos. Qualquer outra (position, z-index, background, transform…)
// é removida, para HTML embutido no documento não sobrepor a interface.
const ALLOWED_STYLE_PROPERTIES = new Set([
  'height',
  'width',
  'min-width',
  'max-width',
  'margin',
  'margin-left',
  'margin-right',
  'margin-top',
  'margin-bottom',
  'padding',
  'padding-left',
  'padding-right',
  'padding-top',
  'padding-bottom',
  'top',
  'left',
  'bottom',
  'right',
  'vertical-align',
  'border-bottom-width',
  'border-top-width',
  'color',
  'font-size',
  // Propriedades que o renderizador LaTeX usa para a página A4 e a
  // formatação do documento (alinhamento, cores definidas pelo autor,
  // tabelas). position/z-index/transform continuam fora.
  'text-align',
  'font-weight',
  'font-style',
  'font-family',
  'font-variant',
  'text-decoration',
  'background-color',
  'border',
  'border-top',
  'border-bottom',
  'border-left',
  'border-right',
  'border-color',
  'border-width',
  'border-style',
  'list-style-type',
  'page-break-after',
  'page-break-before',
  'break-after',
  'break-before',
  'text-indent',
  'letter-spacing',
  'line-height',
  'min-height',
  'display',
]);

let hooksInstalled = false;

function installSanitizeHooks(): void {
  if (hooksInstalled) return;
  hooksInstalled = true;

  DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
    if (data.attrName === 'style') {
      data.attrValue = data.attrValue
        .split(';')
        .map((declaration) => declaration.trim())
        .filter((declaration) => {
          const property = declaration.split(':')[0]?.trim().toLowerCase();
          return (
            property !== undefined &&
            ALLOWED_STYLE_PROPERTIES.has(property) &&
            !/url\s*\(|expression\s*\(/i.test(declaration)
          );
        })
        .join('; ');
      if (data.attrValue === '') data.keepAttr = false;
    }
  });

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    // Checkbox de lista de tarefas é o único <input> legítimo no
    // documento, e sempre desabilitado (só visual).
    if (node.tagName === 'INPUT') {
      node.setAttribute('type', 'checkbox');
      node.setAttribute('disabled', '');
      node.removeAttribute('name');
      node.removeAttribute('value');
    }
    if (node.tagName === 'A' && node.getAttribute('target') === '_blank') {
      node.setAttribute('rel', 'noopener noreferrer');
    }
  });
}

export function sanitizeHtml(html: string): string {
  installSanitizeHooks();
  return DOMPurify.sanitize(html);
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* --- Detecção de fórmulas (para carregar o KaTeX sob demanda) ------- */

const LATEX_MATH_ENVIRONMENTS =
  /\\begin\{(equation\*?|align\*?|alignat\*?|flalign\*?|gather\*?|multline\*?|eqnarray\*?|displaymath|pmatrix|bmatrix|vmatrix|Bmatrix|cases|split|aligned)\}|\\\[|\\\(/;

export function hasMath(mode: DocumentMode, content: string): boolean {
  if (mode === 'latex') {
    return content.includes('$') || LATEX_MATH_ENVIRONMENTS.test(content);
  }
  return /\$\$[\s\S]+?\$\$/.test(content) || /\$[^$\n]+?\$/.test(content);
}

/* --- KaTeX ----------------------------------------------------------- */

const KATEX_MACROS = {
  '\\R': '\\mathbb{R}',
  '\\N': '\\mathbb{N}',
  '\\Z': '\\mathbb{Z}',
  '\\C': '\\mathbb{C}',
};

function renderFormula(
  katex: KatexLike | null,
  math: string,
  displayMode: boolean,
): string {
  if (!katex) {
    // Chunk do KaTeX ainda carregando: mostra a fonte escapada.
    const delimiters = displayMode ? '$$' : '$';
    return `<span class="latex-pending">${escapeHtml(
      `${delimiters}${math.trim()}${delimiters}`,
    )}</span>`;
  }
  try {
    return katex.renderToString(math.trim(), {
      displayMode,
      throwOnError: false,
      trust: false,
      macros: KATEX_MACROS,
    });
  } catch {
    return `<span class="latex-error">${escapeHtml(math)}</span>`;
  }
}

/* --- Markdown -------------------------------------------------------- */

/** O documento tem bloco de código cercado? (para carregar o highlight) */
export function hasCodeFence(content: string): boolean {
  return /^```/m.test(content) || /^~~~/m.test(content);
}

function renderCodeBlock(
  text: string,
  lang: string | undefined,
  highlighter: CodeHighlighter | null,
): string {
  const language = (lang ?? '').trim().split(/\s+/)[0].toLowerCase();
  if (highlighter && language && highlighter.getLanguage(language)) {
    try {
      const highlighted = highlighter.highlight(text, {
        language,
        ignoreIllegals: true,
      }).value;
      return `<pre><code class="hljs language-${escapeHtml(language)}">${highlighted}</code></pre>\n`;
    } catch {
      // Cai para o bloco escapado abaixo.
    }
  }
  const className = language
    ? ` class="language-${escapeHtml(language)}"`
    : '';
  return `<pre><code${className}>${escapeHtml(text)}</code></pre>\n`;
}

// Process LaTeX within markdown content
function processLatexInMarkdown(text: string, katex: KatexLike | null): string {
  // First, protect code blocks
  const codeBlocks: string[] = [];
  let processed = text.replace(/```[\s\S]*?```/g, (match) => {
    codeBlocks.push(match);
    return `%%CODEBLOCK_${codeBlocks.length - 1}%%`;
  });

  const inlineCode: string[] = [];
  processed = processed.replace(/`[^`]+`/g, (match) => {
    inlineCode.push(match);
    return `%%INLINECODE_${inlineCode.length - 1}%%`;
  });

  // Process display math $$...$$
  processed = processed.replace(/\$\$([\s\S]*?)\$\$/g, (_, math: string) => {
    return `<div class="latex-display-math">${renderFormula(katex, math, true)}</div>`;
  });

  // Process inline math $...$
  processed = processed.replace(/\$([^$\n]+?)\$/g, (_, math: string) => {
    return renderFormula(katex, math, false);
  });

  // Restore inline code
  processed = processed.replace(/%%INLINECODE_(\d+)%%/g, (_, idx: string) => {
    return inlineCode[parseInt(idx)];
  });

  // Restore code blocks
  processed = processed.replace(/%%CODEBLOCK_(\d+)%%/g, (_, idx: string) => {
    return codeBlocks[parseInt(idx)];
  });

  return processed;
}

export function renderMarkdown(
  content: string,
  katex: KatexLike | null,
  highlighter: CodeHighlighter | null = null,
): string {
  const processed = processLatexInMarkdown(content, katex);
  const parser = new Marked({
    breaks: true,
    gfm: true,
    renderer: {
      code: ({ text, lang }) => renderCodeBlock(text, lang, highlighter),
    },
  });
  return sanitizeHtml(parser.parse(processed) as string);
}

/* --- LaTeX ----------------------------------------------------------- */

/**
 * Preview LaTeX estilo Overleaf: o parser de documento acadêmico em
 * latex.ts gera páginas A4 (margens do geometry, capa como página
 * própria, numeração) e aqui o HTML passa pela sanitização.
 */
export function renderLatex(content: string, katex: KatexLike | null): string {
  return sanitizeHtml(
    renderLatexDocument(content, (math, displayMode) =>
      renderFormula(katex, math, displayMode),
    ),
  );
}

export function renderDocument(
  mode: DocumentMode,
  content: string,
  katex: KatexLike | null,
  highlighter: CodeHighlighter | null = null,
): string {
  try {
    return mode === 'latex'
      ? renderLatex(content, katex)
      : renderMarkdown(content, katex, highlighter);
  } catch {
    return mode === 'latex'
      ? '<p class="latex-error">Error rendering LaTeX</p>'
      : '<p>Error rendering markdown</p>';
  }
}

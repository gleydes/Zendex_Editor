import DOMPurify from 'dompurify';
import { Marked } from 'marked';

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
  /\\begin\{(equation\*?|align\*?|gather\*?|pmatrix|bmatrix|cases)\}/;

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

// Extract the document body content from a LaTeX document
function extractDocumentBody(latex: string): string {
  const beginMatch = latex.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  if (beginMatch) {
    return beginMatch[1].trim();
  }
  return latex;
}

// Extract title, author, date
function extractMetadata(latex: string) {
  const title = latex.match(/\\title\{([^}]*)\}/)?.[1] || '';
  const author = latex.match(/\\author\{([^}]*)\}/)?.[1] || '';
  const date = latex.match(/\\date\{([^}]*)\}/)?.[1] || '';
  return { title, author, date };
}

// Convert LaTeX to HTML-like structure. O texto do usuário entra sem
// escape nas substituições abaixo; quem garante a segurança é a
// sanitização (DOMPurify) aplicada no fim de renderLatex.
function latexToHtml(latex: string, katex: KatexLike | null): string {
  const body = extractDocumentBody(latex);
  const metadata = extractMetadata(latex);

  let html = '';

  // Title
  if (metadata.title && body.includes('\\maketitle')) {
    html += `<div class="latex-title">`;
    html += `<h1>${escapeHtml(metadata.title)}</h1>`;
    if (metadata.author) html += `<p class="latex-author">${escapeHtml(metadata.author)}</p>`;
    if (metadata.date) {
      const dateStr = metadata.date === '\\today' ? new Date().toLocaleDateString('pt-BR') : escapeHtml(metadata.date);
      html += `<p class="latex-date">${dateStr}</p>`;
    }
    html += `</div>`;
  }

  // Process the body
  let processed = body;

  // Remove \maketitle
  processed = processed.replace(/\\maketitle/g, '');

  // Sections
  processed = processed.replace(/\\section\{([^}]*)\}/g, '<h2 class="latex-section">$1</h2>');
  processed = processed.replace(/\\subsection\{([^}]*)\}/g, '<h3 class="latex-subsection">$1</h3>');
  processed = processed.replace(/\\subsubsection\{([^}]*)\}/g, '<h4 class="latex-subsubsection">$1</h4>');

  // Bold and italic
  processed = processed.replace(/\\textbf\{([^}]*)\}/g, '<strong>$1</strong>');
  processed = processed.replace(/\\textit\{([^}]*)\}/g, '<em>$1</em>');
  processed = processed.replace(/\\emph\{([^}]*)\}/g, '<em>$1</em>');

  // Text command
  processed = processed.replace(/\\text\{([^}]*)\}/g, '<span>$1</span>');

  // Display math environments
  for (const env of ['equation', 'align', 'align*', 'gather'] as const) {
    const pattern = new RegExp(
      `\\\\begin\\{${env.replace('*', '\\*')}\\}([\\s\\S]*?)\\\\end\\{${env.replace('*', '\\*')}\\}`,
      'g',
    );
    processed = processed.replace(pattern, (_, math: string) => {
      return `<div class="latex-display-math">${renderFormula(katex, math, true)}</div>`;
    });
  }

  // Matrix/cases environments (inline)
  for (const env of ['pmatrix', 'bmatrix', 'cases'] as const) {
    const pattern = new RegExp(
      `\\\\begin\\{${env}\\}([\\s\\S]*?)\\\\end\\{${env}\\}`,
      'g',
    );
    processed = processed.replace(pattern, (_, math: string) => {
      return renderFormula(katex, `\\begin{${env}}${math}\\end{${env}}`, false);
    });
  }

  // Display math $$...$$ (antes do inline, para não casar pela metade)
  processed = processed.replace(/\$\$([\s\S]*?)\$\$/g, (_, math: string) => {
    return `<div class="latex-display-math">${renderFormula(katex, math, true)}</div>`;
  });

  // Inline math $...$
  processed = processed.replace(/\$([^$]+)\$/g, (_, math: string) => {
    return renderFormula(katex, math, false);
  });

  // \LaTeX{} command
  processed = processed.replace(/\\LaTeX\{\}/g, '<span class="latex-cmd">LaTeX</span>');
  processed = processed.replace(/\\TeX\{\}/g, '<span class="latex-cmd">TeX</span>');

  // Itemize and enumerate
  processed = processed.replace(/\\begin\{itemize\}([\s\S]*?)\\end\{itemize\}/g, (_, content: string) => {
    const items = content.split('\\item').filter((i: string) => i.trim());
    return '<ul class="latex-list">' + items.map((i: string) => `<li>${i.trim()}</li>`).join('') + '</ul>';
  });

  processed = processed.replace(/\\begin\{enumerate\}([\s\S]*?)\\end\{enumerate\}/g, (_, content: string) => {
    const items = content.split('\\item').filter((i: string) => i.trim());
    return '<ol class="latex-list">' + items.map((i: string) => `<li>${i.trim()}</li>`).join('') + '</ol>';
  });

  // Convert remaining paragraphs
  const paragraphs = processed.split(/\n\n+/);
  html += paragraphs
    .map((p) => {
      const trimmed = p.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('<h') || trimmed.startsWith('<div') || trimmed.startsWith('<ul') || trimmed.startsWith('<ol')) {
        return trimmed;
      }
      return `<p>${trimmed.replace(/\n/g, ' ')}</p>`;
    })
    .join('\n');

  return html;
}

export function renderLatex(content: string, katex: KatexLike | null): string {
  return sanitizeHtml(latexToHtml(content, katex));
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

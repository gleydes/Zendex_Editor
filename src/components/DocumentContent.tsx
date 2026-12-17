import { useEffect, useMemo, useRef } from 'react';
import { marked } from 'marked';
import katex from 'katex';

/**
 * Conteúdo renderizado do documento (Markdown ou LaTeX), sem nenhum
 * elemento de interface. É usado pelo preview de tela e pela área de
 * impressão (Exportar PDF), para os dois mostrarem exatamente o mesmo
 * documento.
 */

export type DocumentMode = 'markdown' | 'latex';

interface DocumentContentProps {
  mode: DocumentMode;
  content: string;
  className?: string;
}

// Render LaTeX with KaTeX
function renderKatexMarkdown(math: string, displayMode: boolean): string {
  try {
    return katex.renderToString(math.trim(), {
      displayMode,
      throwOnError: false,
      trust: true,
    });
  } catch {
    return `<span class="latex-error">${math}</span>`;
  }
}

// Process LaTeX within markdown content
function processLatexInMarkdown(text: string): string {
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
  processed = processed.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
    return `<div class="latex-display-math">${renderKatexMarkdown(math, true)}</div>`;
  });

  // Process inline math $...$
  processed = processed.replace(/\$([^$\n]+?)\$/g, (_, math) => {
    return renderKatexMarkdown(math, false);
  });

  // Restore inline code
  processed = processed.replace(/%%INLINECODE_(\d+)%%/g, (_, idx) => {
    return inlineCode[parseInt(idx)];
  });

  // Restore code blocks
  processed = processed.replace(/%%CODEBLOCK_(\d+)%%/g, (_, idx) => {
    return codeBlocks[parseInt(idx)];
  });

  return processed;
}

// Configure marked
marked.setOptions({
  breaks: true,
  gfm: true,
});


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

// Convert LaTeX to HTML-like structure
function latexToHtml(latex: string): string {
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

  // Display math (equation environments)
  processed = processed.replace(
    /\\begin\{equation\}([\s\S]*?)\\end\{equation\}/g,
    (_, math) => `<div class="latex-display-math">${renderKatex(math.trim(), true)}</div>`
  );

  processed = processed.replace(
    /\\begin\{align\}([\s\S]*?)\\end\{align\}/g,
    (_, math) => `<div class="latex-display-math">${renderKatex(math.trim(), true)}</div>`
  );

  processed = processed.replace(
    /\\begin\{align\*\}([\s\S]*?)\\end\{align\*\}/g,
    (_, math) => `<div class="latex-display-math">${renderKatex(math.trim(), true)}</div>`
  );

  processed = processed.replace(
    /\\begin\{gather\}([\s\S]*?)\\end\{gather\}/g,
    (_, math) => `<div class="latex-display-math">${renderKatex(math.trim(), true)}</div>`
  );

  // pmatrix
  processed = processed.replace(
    /\\begin\{pmatrix\}([\s\S]*?)\\end\{pmatrix\}/g,
    (_, math) => renderKatex(`\\begin{pmatrix}${math}\\end{pmatrix}`, false)
  );

  // bmatrix
  processed = processed.replace(
    /\\begin\{bmatrix\}([\s\S]*?)\\end\{bmatrix\}/g,
    (_, math) => renderKatex(`\\begin{bmatrix}${math}\\end{bmatrix}`, false)
  );

  // cases
  processed = processed.replace(
    /\\begin\{cases\}([\s\S]*?)\\end\{cases\}/g,
    (_, math) => renderKatex(`\\begin{cases}${math}\\end{cases}`, false)
  );

  // Inline math $...$
  processed = processed.replace(/\$([^$]+)\$/g, (_, math) => {
    return renderKatex(math.trim(), false);
  });

  // Display math $$...$$
  processed = processed.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
    return `<div class="latex-display-math">${renderKatex(math.trim(), true)}</div>`;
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
    .map(p => {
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

function renderKatex(math: string, displayMode: boolean): string {
  try {
    // Clean up the math
    let cleanMath = math
      .replace(/\\begin\{equation\}/g, '')
      .replace(/\\end\{equation\}/g, '')
      .replace(/\\begin\{align\}/g, '')
      .replace(/\\end\{align\}/g, '')
      .replace(/\\begin\{align\*\}/g, '')
      .replace(/\\end\{align\*\}/g, '')
      .replace(/\\begin\{gather\}/g, '')
      .replace(/\\end\{gather\}/g, '')
      .replace(/\\begin\{pmatrix\}/g, '')
      .replace(/\\end\{pmatrix\}/g, '')
      .replace(/\\begin\{bmatrix\}/g, '')
      .replace(/\\end\{bmatrix\}/g, '')
      .replace(/\\begin\{cases\}/g, '')
      .replace(/\\end\{cases\}/g, '')
      .trim();
    
    return katex.renderToString(cleanMath, {
      displayMode,
      throwOnError: false,
      trust: true,
      macros: {
        '\\R': '\\mathbb{R}',
        '\\N': '\\mathbb{N}',
        '\\Z': '\\mathbb{Z}',
        '\\C': '\\mathbb{C}',
      },
    });
  } catch (e) {
    return `<span class="latex-error" title="${String(e)}">${escapeHtml(math)}</span>`;
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}


export function DocumentContent({ mode, content, className }: DocumentContentProps) {
  const ref = useRef<HTMLDivElement>(null);

  const html = useMemo(() => {
    try {
      if (mode === 'latex') return latexToHtml(content);
      const processed = processLatexInMarkdown(content);
      return marked(processed) as string;
    } catch {
      return mode === 'latex'
        ? '<p class="latex-error">Error rendering LaTeX</p>'
        : '<p>Error rendering markdown</p>';
    }
  }, [mode, content]);

  // Imagens que falham ao carregar (ex.: ![img](/capa.png) sem o arquivo)
  // somem em vez de deixar o ícone de imagem quebrada — na tela e no PDF.
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const hide = (img: HTMLImageElement) => {
      img.style.display = 'none';
      const parent = img.parentElement;
      if (
        parent &&
        parent.tagName === 'P' &&
        !parent.textContent?.trim() &&
        parent.querySelectorAll('img').length === 1
      ) {
        parent.style.display = 'none';
      }
    };
    const imgs = Array.from(root.querySelectorAll('img'));
    const onError = (e: Event) => hide(e.currentTarget as HTMLImageElement);
    imgs.forEach((img) => {
      if (img.complete && img.naturalWidth === 0) hide(img);
      else img.addEventListener('error', onError);
    });
    return () => imgs.forEach((img) => img.removeEventListener('error', onError));
  }, [html]);

  return (
    <div
      ref={ref}
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

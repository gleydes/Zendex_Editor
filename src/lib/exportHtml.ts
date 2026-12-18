import {
  escapeHtml,
  renderDocument,
  type CodeHighlighter,
  type KatexLike,
} from './renderDocument';
import { languageById, type LanguageId } from './languages';

/**
 * Exportar HTML (Fase 3): um arquivo único e autossuficiente, com o
 * CSS embutido, imagens embutidas (data URI já vão no documento),
 * fórmulas já renderizadas pelo KaTeX e highlight nos blocos de
 * código. Sem JavaScript: abrir em qualquer navegador, anexar em
 * e-mail ou publicar como está.
 *
 * Limite honesto: as fontes do KaTeX não são embutidas (seriam
 * centenas de kB em base64); o CSS do KaTeX vai junto e o navegador
 * usa a fonte serifada de reserva para os glifos matemáticos.
 */

const EXPORT_CSS = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 2.5rem 1.25rem;
    font-family: "Inter", -apple-system, "Segoe UI", Roboto, sans-serif;
    color: #1f2937; background: #ffffff; line-height: 1.65;
  }
  main { max-width: 46rem; margin: 0 auto; }
  h1, h2, h3, h4 { line-height: 1.25; margin: 1.4em 0 0.6em; }
  h1 { font-size: 2rem; } h2 { font-size: 1.5rem; } h3 { font-size: 1.2rem; }
  a { color: #0891b2; }
  img { max-width: 100%; height: auto; border-radius: 8px; }
  code {
    font-family: "JetBrains Mono", ui-monospace, Consolas, monospace;
    font-size: 0.9em; background: #f1f5f9; padding: 0.1em 0.35em;
    border-radius: 4px;
  }
  pre {
    background: #121218; color: #e8e8f0; padding: 1rem;
    border-radius: 10px; overflow-x: auto;
  }
  pre code { background: none; padding: 0; color: inherit; }
  blockquote {
    margin: 1em 0; padding: 0.2em 1em; color: #64748b;
    border-left: 3px solid #a855f7;
  }
  table { border-collapse: collapse; margin: 1em 0; }
  th, td { border: 1px solid #e2e8f0; padding: 0.45em 0.8em; }
  th { background: #f8fafc; }
  hr { border: none; border-top: 1px solid #e2e8f0; margin: 2em 0; }
  .latex-title { text-align: center; margin-bottom: 2rem; }
  .latex-display-math { text-align: center; margin: 1.2em 0; overflow-x: auto; position: relative; }
  .latex-error { color: #dc2626; }
  /* LaTeX estilo Overleaf: folhas A4 sobre fundo neutro. */
  body:has(.latex-document) { background: #e9e9ee; }
  main:has(.latex-document) { max-width: none; }
  .latex-document { display: flex; flex-direction: column; align-items: center; }
  .latex-page {
    position: relative; box-sizing: border-box; background: #ffffff;
    color: #1a1a1a; box-shadow: 0 2px 14px rgba(10,10,20,.28);
    margin: 0 auto 2.2em; line-height: 1.55; hyphens: auto;
    font-family: "Latin Modern Roman", "Computer Modern", Georgia, "Times New Roman", serif;
  }
  .latex-twocolumn { columns: 2; column-gap: 2.2em; }
  .latex-page-number { position: absolute; left: 0; right: 0; bottom: 2.2em; text-align: center; font-size: .92em; }
  .latex-page p { margin: 0 0 .55em; text-align: justify; text-indent: 1.4em; }
  .latex-page h1 + p, .latex-page h2 + p, .latex-page h3 + p, .latex-page h4 + p,
  .latex-page .latex-titlepage p, .latex-page p[style*="center"],
  .latex-page li p, .latex-page td p, .latex-page .latex-abstract p { text-indent: 0; }
  .latex-page li p, .latex-page td p { margin: 0; text-align: inherit; }
  .latex-page .latex-part { font-size: 1.9em; text-align: center; }
  .latex-page .latex-chapter { font-size: 1.65em; }
  .latex-page .latex-section { font-size: 1.35em; margin: 1.5em 0 .55em; }
  .latex-page .latex-subsection { font-size: 1.18em; margin: 1.25em 0 .45em; }
  .latex-page .latex-subsubsection { font-size: 1.05em; margin: 1.1em 0 .4em; }
  .latex-titlepage { display: flex; flex-direction: column; min-height: 52em; }
  .latex-vfill { flex: 1 1 auto; min-height: 1.2em; }
  .latex-hfill { display: inline-block; min-width: 2em; }
  .latex-rule { border-top: 1.4px solid currentColor; margin: .35em auto; }
  .latex-rule-block { display: inline-block; background: currentColor; vertical-align: middle; }
  .latex-br-space { display: block; }
  .latex-hspace { display: inline-block; }
  .latex-fbox { border: 1px solid currentColor; padding: .12em .35em; }
  .latex-colorbox { padding: .1em .3em; }
  .latex-parbox, .latex-minipage { display: inline-block; vertical-align: top; }
  .latex-abstract { margin: 1.2em 2.2em; font-size: .94em; }
  .latex-abstract-title { text-align: center; font-size: 1.05em; }
  .latex-page blockquote { margin: 1em 2em; border: none; color: inherit; }
  .latex-page .latex-list { margin: .6em 0 .9em; padding-left: 2.2em; }
  .latex-description dt { font-weight: 700; margin-top: .5em; }
  .latex-description dd { margin: 0 0 .4em 1.8em; text-align: justify; }
  .latex-figure { margin: 1.2em 0; text-align: center; }
  .latex-caption { font-size: .92em; text-align: center; margin: .6em 1em; }
  .latex-image-placeholder, .latex-external, .latex-tikz-placeholder {
    border: 1.5px dashed #b6b6c4; border-radius: .4em; padding: 1.4em 1em;
    margin: .8em auto; color: #6b7280; text-align: center; max-width: 26em;
    font-family: "Inter", sans-serif; font-size: .85em;
  }
  .latex-table-wrap { margin: 1em 0; overflow-x: auto; }
  .latex-table { border-collapse: collapse; margin: 0 auto; }
  .latex-table td { border: none; padding: .32em .65em; vertical-align: top; }
  .latex-table-bordered td { border: 1px solid #9a9aa8; }
  .latex-row-top-border td { border-top: 1.4px solid #444452; }
  .latex-row-bottom-border td { border-bottom: 1.4px solid #444452; }
  .latex-eq-number { position: absolute; right: 0; top: 50%; transform: translateY(-50%); }
  .latex-verbatim { background: #f6f6f8; color: #1a1a1a; border: 1px solid #e2e2ea; }
  .latex-box { border: 1px solid #c9c9d6; border-radius: .45em; padding: .9em 1.2em; margin: 1em 0; background: #fbfbfd; }
  .latex-box-title { font-weight: 700; margin-bottom: .5em; }
  .latex-toc ul { list-style: none; padding: 0; }
  .latex-toc li { margin: .32em 0; }
  .latex-toc a { color: inherit; text-decoration: none; }
  .latex-toc-level-3 { padding-left: 1.6em; }
  .latex-toc-level-4 { padding-left: 3.2em; }
  .latex-footnotes { border-top: 1px solid #9a9aa8; margin-top: 2em; padding-top: .6em; font-size: .85em; }
  .latex-bib-list { list-style: none; padding-left: 0; }
  .latex-bib-list li { margin: .45em 0; padding-left: 2.4em; text-indent: -2.4em; text-align: justify; }
  .latex-bib-list li p { display: inline; text-indent: 0; }
  @media print {
    body:has(.latex-document) { background: #ffffff; }
    .latex-page { width: auto !important; min-height: 0 !important; padding: 0 !important; box-shadow: none; margin: 0; break-after: page; }
    .latex-page:last-child { break-after: auto; }
    .latex-page-number { display: none; }
    .latex-titlepage { min-height: 0; }
  }
  .hljs-keyword, .hljs-selector-tag, .hljs-doctag, .hljs-template-tag, .hljs-type { color: #c084fc; }
  .hljs-string, .hljs-regexp, .hljs-meta .hljs-string { color: #7ee8c7; }
  .hljs-number, .hljs-literal, .hljs-variable, .hljs-template-variable { color: #fbbf24; }
  .hljs-comment, .hljs-quote { color: #8a8a9e; font-style: italic; }
  .hljs-title, .hljs-title.function_, .hljs-section { color: #00f0ff; }
  .hljs-title.class_, .hljs-built_in { color: #93c5fd; }
  .hljs-name, .hljs-tag { color: #f472b6; }
  .hljs-attr, .hljs-attribute, .hljs-property, .hljs-params { color: #a5b4fc; }
  .hljs-symbol, .hljs-bullet, .hljs-link { color: #00f0ff; }
  .hljs-addition { color: #7ee8c7; }
  .hljs-deletion { color: #f87171; }
  footer {
    max-width: 46rem; margin: 3rem auto 0; padding-top: 1rem;
    border-top: 1px solid #e2e8f0; color: #94a3b8; font-size: 0.8rem;
  }
`;

export interface ExportHtmlOptions {
  fileName: string;
  language: LanguageId;
  content: string;
  katex?: KatexLike | null;
  highlighter?: CodeHighlighter | null;
  /** CSS do KaTeX (sem fontes) quando há fórmulas renderizadas. */
  katexCss?: string;
}

function documentBody(options: ExportHtmlOptions): string {
  const { language, content, katex = null, highlighter = null } = options;
  if (language === 'markdown' || language === 'latex') {
    return renderDocument(language, content, katex, highlighter);
  }
  if (language === 'html') {
    // O próprio documento já é HTML: exportar é ele mesmo (tratado
    // fora, sem embrulho). Aqui, só por segurança, devolve o conteúdo.
    return content;
  }
  // Código: página com o fonte destacado (ou escapado).
  const def = languageById(language);
  const hljsName = language === 'csharp' ? 'csharp' : language;
  if (highlighter && highlighter.getLanguage(hljsName)) {
    try {
      const highlighted = highlighter.highlight(content, {
        language: hljsName,
        ignoreIllegals: true,
      }).value;
      return `<h1>${escapeHtml(options.fileName)}</h1><pre><code class="hljs language-${hljsName}">${highlighted}</code></pre>`;
    } catch {
      // Cai para o bloco escapado.
    }
  }
  void def;
  return `<h1>${escapeHtml(options.fileName)}</h1><pre><code>${escapeHtml(content)}</code></pre>`;
}

/** HTML completo e autossuficiente do documento/código ativo. */
export function buildExportHtml(options: ExportHtmlOptions): string {
  if (options.language === 'html') return options.content;
  const title = options.fileName.replace(/\.[^.]+$/, '').trim() || 'documento';
  const katexCss = options.katexCss
    ? `\n  <style>${options.katexCss}</style>`
    : '';
  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>${EXPORT_CSS}</style>${katexCss}
</head>
<body>
  <main>
${documentBody(options)}
  </main>
  <footer>Gerado com o ZendeX Editor</footer>
</body>
</html>
`;
}

/** Nome do arquivo exportado: mesmo nome, extensão .html. */
export function exportHtmlFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim() || 'documento';
  return `${base}.html`;
}

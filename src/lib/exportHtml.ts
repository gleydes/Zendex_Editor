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
  .latex-display-math { text-align: center; margin: 1.2em 0; overflow-x: auto; }
  .latex-error { color: #dc2626; }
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

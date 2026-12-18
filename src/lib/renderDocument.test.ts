import hljs from 'highlight.js/lib/common';
import katex from 'katex';
import { describe, expect, it } from 'vitest';
import {
  hasCodeFence,
  hasMath,
  renderLatex,
  renderMarkdown,
  sanitizeHtml,
  type KatexLike,
} from './renderDocument';

const katexLike = katex as KatexLike;

describe('sanitização (XSS)', () => {
  it('remove script, handlers inline e URLs javascript: do Markdown', () => {
    const html = renderMarkdown(
      [
        '# Título',
        '',
        '<script>alert(1)</script>',
        '',
        '<img src="x" onerror="alert(1)">',
        '',
        '[clique](javascript:alert(1))',
        '',
        '<iframe src="https://evil.example"></iframe>',
      ].join('\n'),
      katexLike,
    );
    expect(html).not.toContain('<script');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('<iframe');
    expect(html).toContain('<h1>Título</h1>');
  });

  it('remove payloads embutidos no LaTeX', () => {
    const html = renderLatex(
      [
        '\\begin{document}',
        '\\section{<img src=x onerror=alert(1)>}',
        '',
        'Texto <script>alert(1)</script> comum.',
        '\\end{document}',
      ].join('\n'),
      katexLike,
    );
    // O payload aparece só como texto escapado, nunca como tag/atributo.
    expect(html).not.toContain('<img');
    expect(html).not.toMatch(/<img[^>]*onerror\s*=/);
    expect(html).not.toContain('<script');
    expect(html).toContain('&lt;img');
    expect(html).toContain('latex-section');
  });

  it('KaTeX com trust:false não gera links nem HTML arbitrário', () => {
    const html = renderMarkdown(
      '$\\href{javascript:alert(1)}{clique}$ e $\\htmlClass{evil}{x}$',
      katexLike,
    );
    // O texto-fonte pode aparecer inerte na anotação MathML; o que não
    // pode existir é um link de verdade.
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('class="evil"');
  });

  it('estilo embutido não sobrepõe a interface, mas o do KaTeX fica', () => {
    const html = sanitizeHtml(
      '<div style="position: fixed; z-index: 9999; height: 1em">x</div>',
    );
    expect(html).not.toContain('position');
    expect(html).not.toContain('z-index');
    expect(html).toContain('height: 1em');
  });

  it('input só sobrevive como checkbox desabilitado', () => {
    const html = sanitizeHtml('<input type="text" name="senha" value="x">');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('disabled');
    expect(html).not.toContain('senha');
  });
});

describe('renderização legítima continua funcionando', () => {
  it('fórmula inline e em bloco renderizam com KaTeX/MathML', () => {
    const html = renderMarkdown(
      'Inline $E = mc^2$ e bloco:\n\n$$\\frac{a}{b} + \\sqrt{x}$$',
      katexLike,
    );
    expect(html).toContain('class="katex"');
    expect(html).toContain('<math');
    expect(html).toContain('latex-display-math');
    // Estilos de dimensionamento do KaTeX preservados.
    expect(html).toMatch(/style="[^"]*height:/);
  });

  it('tabela, checkbox de tarefa e imagem do Markdown sobrevivem', () => {
    const html = renderMarkdown(
      [
        '- [x] feito',
        '- [ ] pendente',
        '',
        '| A | B |',
        '|---|---|',
        '| 1 | 2 |',
        '',
        '![capa](https://example.com/capa.png)',
      ].join('\n'),
      katexLike,
    );
    expect(html).toContain('<table>');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('checked');
    expect(html).toContain('<img src="https://example.com/capa.png"');
  });

  it('documento LaTeX com título, seção e equação', () => {
    const html = renderLatex(
      [
        '\\title{Meu Artigo}',
        '\\author{Autor}',
        '\\begin{document}',
        '\\maketitle',
        '\\section{Introdução}',
        '',
        'Texto com \\textbf{negrito} e $x^2$.',
        '',
        '\\begin{equation}',
        'a^2 + b^2 = c^2',
        '\\end{equation}',
        '\\end{document}',
      ].join('\n'),
      katexLike,
    );
    expect(html).toContain('Meu Artigo');
    expect(html).toContain('latex-section');
    expect(html).toContain('<strong>negrito</strong>');
    expect(html).toContain('class="katex"');
  });

  it('sem KaTeX carregado, fórmula aparece como fonte escapada', () => {
    const html = renderMarkdown('Valor $x < y$ aqui', null);
    expect(html).toContain('latex-pending');
    expect(html).toContain('$x &lt; y$');
  });
});

describe('hasMath (carga sob demanda do KaTeX)', () => {
  it('detecta fórmula no Markdown e no LaTeX', () => {
    expect(hasMath('markdown', 'texto $x^2$')).toBe(true);
    expect(hasMath('markdown', '$$x^2$$')).toBe(true);
    expect(hasMath('markdown', 'só texto, sem fórmula')).toBe(false);
    expect(hasMath('latex', '\\begin{equation}x\\end{equation}')).toBe(true);
    expect(hasMath('latex', '\\section{Sem fórmula}')).toBe(false);
  });
});


describe('highlight de blocos de código', () => {
  it('detecta bloco cercado para carregar o highlight sob demanda', () => {
    expect(hasCodeFence('```python\nprint(1)\n```')).toBe(true);
    expect(hasCodeFence('texto `inline` só')).toBe(false);
  });

  it('bloco com linguagem ganha spans hljs e segue sanitizado', () => {
    const html = renderMarkdown(
      ['```python', 'def aula():', '    return "<script>"', '```'].join('\n'),
      katexLike,
      hljs,
    );
    expect(html).toContain('hljs language-python');
    expect(html).toContain('hljs-keyword');
    expect(html).not.toContain('<script>');
  });

  it('sem highlighter ou linguagem desconhecida, bloco escapado', () => {
    const semHighlight = renderMarkdown('```python\nprint(1)\n```', katexLike);
    expect(semHighlight).toContain('language-python');
    expect(semHighlight).not.toContain('hljs-keyword');
    const desconhecida = renderMarkdown(
      '```linguagem-inventada\n<b>x</b>\n```',
      katexLike,
      hljs,
    );
    expect(desconhecida).not.toContain('<b>x</b>');
    expect(desconhecida).toContain('&lt;b&gt;');
  });
});

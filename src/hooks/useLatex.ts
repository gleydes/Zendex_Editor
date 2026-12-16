import { useState, useCallback } from 'react';

const DEFAULT_LATEX = `\\documentclass{article}
\\usepackage[utf8]{inputenc}
\\usepackage{amsmath}
\\usepackage{amssymb}
\\usepackage{geometry}
\\geometry{a4paper, margin=1in}

\\title{Exemplo de Documento LaTeX}
\\author{Editor LaTeX}
\\date{\\today}

\\begin{document}

\\maketitle

\\section{Introdução}
Este é um exemplo de documento \\LaTeX{} criado no editor.

\\section{Fórmulas Matemáticas}

\\subsection{Equação de Euler}
A famosa identidade de Euler:
\\begin{equation}
  e^{i\\pi} + 1 = 0
\\end{equation}

\\subsection{Fórmula Quadrática}
As raízes de $ax^2 + bx + c = 0$ são dadas por:
\\begin{equation}
  x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
\\end{equation}

\\subsection{Integral}
\\begin{equation}
  \\int_{0}^{\\infty} e^{-x^2} \\, dx = \\frac{\\sqrt{\\pi}}{2}
\\end{equation}

\\subsection{Série de Taylor}
\\begin{equation}
  e^x = \\sum_{n=0}^{\\infty} \\frac{x^n}{n!} = 1 + x + \\frac{x^2}{2!} + \\frac{x^3}{3!} + \\cdots
\\end{equation}

\\subsection{Matrizes}
\\begin{equation}
  A = \\begin{pmatrix}
    a_{11} & a_{12} & \\cdots & a_{1n} \\\\
    a_{21} & a_{22} & \\cdots & a_{2n} \\\\
    \\vdots & \\vdots & \\ddots & \\vdots \\\\
    a_{m1} & a_{m2} & \\cdots & a_{mn}
  \\end{pmatrix}
\\end{equation}

\\section{Conclusão}
O \\LaTeX{} é uma ferramenta poderosa para documentação científica.

\\end{document}
`;

export function useLatex(initialContent?: string) {
  const [content, setContent] = useState(initialContent ?? DEFAULT_LATEX);

  const insertText = useCallback((text: string) => {
    const textarea = document.getElementById('latex-editor') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newContent = content.substring(0, start) + text + content.substring(end);
    
    setContent(newContent);
    
    setTimeout(() => {
      textarea.focus();
      const newPos = start + text.length;
      textarea.setSelectionRange(newPos, newPos);
    }, 0);
  }, [content]);

  const wrapSelection = useCallback((before: string, after: string) => {
    const textarea = document.getElementById('latex-editor') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.substring(start, end);
    const newContent = content.substring(0, start) + before + selected + after + content.substring(end);
    
    setContent(newContent);
    
    setTimeout(() => {
      textarea.focus();
      if (selected.length > 0) {
        textarea.setSelectionRange(start + before.length, start + before.length + selected.length);
      } else {
        const newPos = start + before.length;
        textarea.setSelectionRange(newPos, newPos);
      }
    }, 0);
  }, [content]);

  const lineCount = content.split('\n').length;
  const charCount = content.length;

  return {
    content,
    setContent,
    insertText,
    wrapSelection,
    lineCount,
    charCount,
  };
}

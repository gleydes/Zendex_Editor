import katex from 'katex';
import { describe, expect, it } from 'vitest';
import { renderLatex, type KatexLike } from './renderDocument';

const katexLike = katex as KatexLike;
const render = (tex: string) => renderLatex(tex, katexLike);

/**
 * Fixture sintética com as mesmas construções da captura do usuário
 * (capa titlepage com cores próprias, tamanhos, \rule, tabular de
 * requisitos com \rowcolor e \cmark) — sem copiar o documento dele.
 */
const DOCUMENTO_ACADEMICO = String.raw`
\documentclass[12pt,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[brazil]{babel}
\usepackage[margin=2.5cm]{geometry}
\usepackage{graphicx}
\usepackage{booktabs}
\usepackage{longtable}
\usepackage{array}
\usepackage{enumitem}
\usepackage{hyperref}
\usepackage{titlesec}
\usepackage{fancyhdr}
\usepackage{tikz}
\usepackage[table]{xcolor}
\definecolor{azulUni}{HTML}{1B3A6B}
\definecolor{vermelhoUni}{RGB}{165,30,35}
\definecolor{cinzaClaro}{gray}{0.92}
\newcommand{\cmark}{\textcolor{green!60!black}{\checkmark}}
\newcommand{\disciplina}[1]{\textbf{#1}}
\title{Projetos Avançados}
\author{Equipe Docente}
\date{\today}
\begin{document}
% ---------- CAPA ----------
\begin{titlepage}
\centering
\vspace*{0.5cm}
{\Huge\bfseries\color{azulUni} Universidade Exemplo -- UNIEX\\[0.3cm]}
{\Large\bfseries Curso de Sistemas de Informação\\[1cm]}
{\color{vermelhoUni}\rule{0.85\textwidth}{1.2pt}}\\[0.6cm]
{\LARGE\bfseries Desenvolvimento de Aplicações Mobile\\[0.4cm]}
{\huge\bfseries\color{vermelhoUni} Projetos Avançados em React Native\\[0.3cm]}
{\large 2º Bimestre -- Semestre 2026.2\\[0.4cm]}
{\color{vermelhoUni}\rule{0.85\textwidth}{1.2pt}}\\[1.5cm]
\vfill
\begin{tabular}{|p{13cm}|}
\hline
\rowcolor{cinzaClaro} \textbf{\color{vermelhoUni}REQUISITOS OBRIGATÓRIOS -- FASE AVANÇADA:}\\[6pt]
\cmark{} Build de produção (APK/AAB) com pipeline \textbf{CI/CD}\\
\cmark{} Integração com API + \textbf{segurança} (token, pinning, criptografia)\\
\cmark{} \textbf{Testes automatizados} (unitários, integração e E2E)\\
\cmark{} \textbf{ARTIGO CIENTÍFICO} com revisão por pares\\
\hline
\end{tabular}
\vfill
{\large\today\\[0.8cm]}
{\normalsize Professor(a): Nome do Docente\hspace{6cm}\\[0.4cm] Carga horária da fase: \textbf{40h}}
\end{titlepage}

\tableofcontents
\newpage

\section{Introdução}
A disciplina \disciplina{Mobile} usa \LaTeX{} e fórmulas como $E = mc^2$.
Texto com acentos: a\c{c}\~ao, cora\c{c}\~ao e 100\% de presen\c{c}a.

\subsection{Objetivos}
\begin{itemize}
\item Primeiro objetivo
\item Segundo, com lista aninhada:
  \begin{enumerate}
  \item subitem um
  \item subitem dois
  \end{enumerate}
\end{itemize}

\section{Resultados}
\begin{equation}
  x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}
  \label{eq:bhaskara}
\end{equation}
A equação \ref{eq:bhaskara} resolve o problema \cite{silva2024}.

\begin{table}[htbp]
\centering
\caption{Notas da turma}
\begin{tabular}{lcr}
\toprule
Aluno & Prova & Média \\
\midrule
Ana & 9,0 & 8,5 \\
Beto & 7,0 & 7,5 \\
\bottomrule
\end{tabular}
\label{tab:notas}
\end{table}

A Tabela \ref{tab:notas} resume as notas\footnote{Notas fictícias para teste.}.

\begin{thebibliography}{9}
\bibitem{silva2024} SILVA, A. \textit{Desenvolvimento Mobile}. Editora Exemplo, 2024.
\end{thebibliography}
\end{document}
`;

describe('documento acadêmico completo (capa da captura)', () => {
  const html = render(DOCUMENTO_ACADEMICO);

  it('não vaza comandos crus do preâmbulo nem da capa', () => {
    for (const cru of [
      '\\documentclass', '\\usepackage', '\\begin{titlepage}',
      '\\centering', '\\vspace', '\\Huge', '\\bfseries', '\\color{',
      '\\rule{', '\\rowcolor', '\\cmark', '% ----------',
      '\\begin{tabular}', '\\hline', '\\end{document}',
    ]) {
      expect(html).not.toContain(cru);
    }
  });

  it('capa vira página própria, centralizada, com cores e tamanhos', () => {
    expect(html).toContain('latex-titlepage');
    expect(html).toContain('Universidade Exemplo – UNIEX');
    expect(html).toContain('color: #1B3A6B');
    expect(html).toContain('font-size: 2.49em');
    expect(html).toContain('Projetos Avançados em React Native');
    expect(html).toContain('color: #a51e23');
    // \rule{0.85\textwidth} vira linha de 85% da largura.
    expect(html).toContain('latex-rule');
    expect(html).toContain('width: 85%');
    // Capa é uma folha separada das demais.
    expect(html.match(/class="latex-page"/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it('tabela de requisitos da capa renderiza com fundo e checkmarks', () => {
    expect(html).toContain('latex-table');
    expect(html).toContain('REQUISITOS OBRIGATÓRIOS');
    expect(html).toContain('background-color: #ebebeb');
    expect(html).toContain('✓');
    expect(html).toContain('Build de produção (APK/AAB)');
    expect(html).toContain('<strong>CI/CD</strong>');
    expect(html).toContain('width: 30.68em'); // p{13cm}
  });

  it('página A4 com margens do geometry (2.5cm) e numeração', () => {
    expect(html).toContain('latex-document');
    expect(html).toContain('width: 48em');
    expect(html).toContain('min-height: 67.9em');
    // 2.5cm de 21cm sobre folha de 48em = 5.71em de margem.
    expect(html).toContain('padding: 5.71em 5.71em 5.71em 5.71em');
    expect(html).toContain('latex-page-number');
  });

  it('sumário gerado, seções numeradas e listas aninhadas', () => {
    expect(html).toContain('Sumário');
    expect(html).toContain('latex-toc');
    expect(html).toContain('>1</span> Introdução');
    expect(html).toContain('>1.1</span> Objetivos');
    expect(html).toContain('<ul class="latex-list">');
    expect(html).toContain('<ol class="latex-list">');
    expect(html).toContain('subitem dois');
  });

  it('macro com argumento, acentos, equação numerada e referências', () => {
    expect(html).toContain('<strong>Mobile</strong>');
    expect(html).toContain('ação');
    expect(html).toContain('100% de presença');
    expect(html).toContain('class="katex"');
    expect(html).toContain('latex-eq-number">(1)</span>');
    expect(html).toContain('A equação <span class="latex-ref">1</span>');
    expect(html).toContain('[1]');
    expect(html).toContain('Referências');
    expect(html).toContain('Desenvolvimento Mobile');
  });

  it('tabela booktabs com caption numerada e nota de rodapé', () => {
    expect(html).toContain('<strong>Tabela 1:</strong> Notas da turma');
    expect(html).toContain('text-align: center');
    expect(html).toContain('text-align: right');
    expect(html).toContain('latex-row-top-border');
    expect(html).toContain('A Tabela <span class="latex-ref">1</span>');
    expect(html).toContain('latex-footnotes');
    expect(html).toContain('Notas fictícias para teste.');
  });
});

describe('famílias de comandos', () => {
  it('fragmento sem document continua funcionando', () => {
    const html = render(String.raw`\section{Solto} Texto \textbf{forte} e $x^2$.`);
    expect(html).toContain('Solto');
    expect(html).toContain('<strong>forte</strong>');
    expect(html).toContain('class="katex"');
  });

  it('maketitle com título, autor e data', () => {
    const html = render(String.raw`
      \title{Meu Artigo}
      \author{Ana \and Beto}
      \date{2026}
      \begin{document}
      \maketitle
      Corpo.
      \end{document}`);
    expect(html).toContain('<h1>Meu Artigo</h1>');
    expect(html).toContain('Ana<br>Beto');
    expect(html).toContain('2026');
  });

  it('formatação, tamanhos e declarações de grupo', () => {
    const html = render(String.raw`
      \textit{itálico} \emph{ênfase} \underline{sublinhado}
      \textsc{versalete} \texttt{código} {\small pequeno}
      {\itshape grupo itálico} normal \textsuperscript{2}`);
    expect(html).toContain('<em>itálico</em>');
    expect(html).toContain('<u>sublinhado</u>');
    expect(html).toContain('font-variant: small-caps');
    expect(html).toContain('<code>código</code>');
    expect(html).toContain('font-size: 0.9em');
    expect(html).toContain('font-style: italic');
    expect(html).toContain('<sup>2</sup>');
  });

  it('cores: definecolor HTML/RGB/rgb/gray, textcolor e mistura xcolor', () => {
    const html = render(String.raw`
      \definecolor{a}{HTML}{FF0000}
      \definecolor{b}{RGB}{0,128,0}
      \definecolor{c}{rgb}{0,0,1}
      \definecolor{d}{gray}{0.5}
      \begin{document}
      \textcolor{a}{vermelho} \textcolor{b}{verde}
      \textcolor{c}{azul} \textcolor{d}{cinza}
      \textcolor{red!50!white}{rosa}
      \end{document}`);
    expect(html).toContain('color: #FF0000');
    expect(html).toContain('color: #008000');
    expect(html).toContain('color: #0000ff');
    expect(html).toContain('color: #808080');
    expect(html).toContain('color: #ff8080');
  });

  it('ambientes: abstract, quote, center, description, figure', () => {
    const html = render(String.raw`
      \begin{document}
      \begin{abstract}Resumo do trabalho.\end{abstract}
      \begin{quote}Citação importante.\end{quote}
      \begin{center}Centralizado\end{center}
      \begin{description}
      \item[Termo] Definição do termo.
      \end{description}
      \begin{figure}
      \includegraphics[width=0.5\textwidth]{grafico.png}
      \caption{Gráfico de resultados}
      \end{figure}
      \end{document}`);
    expect(html).toContain('Resumo');
    expect(html).toContain('Resumo do trabalho.');
    expect(html).toContain('<blockquote');
    expect(html).toContain('text-align: center');
    expect(html).toContain('<dt>Termo</dt>');
    expect(html).toContain('Imagem: <code>grafico.png</code>');
    expect(html).toContain('<strong>Figura 1:</strong> Gráfico de resultados');
  });

  it('matemática: align, gather, display e inline', () => {
    const html = render(String.raw`
      \begin{document}
      Inline \(a+b\) e display:
      \[ c = d \]
      \begin{align}
      x &= 1 \\
      y &= 2
      \end{align}
      \begin{gather}
      p = q
      \end{gather}
      \end{document}`);
    expect(html.match(/class="katex"/g)?.length).toBeGreaterThanOrEqual(4);
    expect(html).toContain('latex-eq-number">(1)</span>');
    expect(html).toContain('latex-eq-number">(2)</span>');
  });

  it('verbatim e lstlisting escapam o conteúdo', () => {
    const html = render(String.raw`
      \begin{document}
      \begin{lstlisting}[language=Python]
      def aula():
          return "<script>"
      \end{lstlisting}
      \verb|codigo <b>|
      \end{document}`);
    expect(html).toContain('latex-verbatim');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('<code>codigo &lt;b&gt;</code>');
  });

  it('tabular com multicolumn, cline e longtable', () => {
    const html = render(String.raw`
      \begin{document}
      \begin{tabular}{|c|c|}
      \hline
      \multicolumn{2}{|c|}{Título da tabela} \\
      \hline
      A & B \\
      \cline{1-2}
      C & D \\
      \hline
      \end{tabular}
      \begin{longtable}{ll}
      \caption{Longa} \\
      X & Y \\
      \endfirsthead
      X & Y \\
      \endhead
      1 & 2 \\
      \end{longtable}
      \end{document}`);
    expect(html).toContain('colspan="2"');
    expect(html).toContain('Título da tabela');
    expect(html).toContain('latex-table-bordered');
    expect(html).toContain('<strong>Tabela 1:</strong> Longa');
    expect(html).toContain('<td style="text-align: left">1</td>');
  });

  it('comando desconhecido degrada sem vazar; tikz vira aviso', () => {
    const html = render(String.raw`
      \begin{document}
      Antes \comandoInventado[opcao]{conteúdo visível} depois.
      \begin{tikzpicture}
      \draw (0,0) -- (1,1);
      \end{tikzpicture}
      \input{capitulo1}
      \end{document}`);
    expect(html).toContain('conteúdo visível');
    expect(html).not.toContain('\\comandoInventado');
    expect(html).toContain('Desenho TikZ');
    expect(html).not.toContain('\\draw');
    expect(html).toContain('Arquivo externo não carregado');
    expect(html).toContain('capitulo1');
  });

  it('quebras de página e numeração romana', () => {
    const html = render(String.raw`
      \documentclass{article}
      \begin{document}
      \pagenumbering{roman}
      Primeira página.
      \newpage
      Segunda página.
      \clearpage
      Terceira página.
      \end{document}`);
    expect(html.match(/class="latex-page"/g)).toHaveLength(3);
    expect(html).toContain('latex-page-number">i</div>');
    expect(html).toContain('latex-page-number">ii</div>');
    expect(html).toContain('latex-page-number">iii</div>');
  });

  it('geometry por comando e papel letter', () => {
    const html = render(String.raw`
      \documentclass[letterpaper,11pt]{article}
      \usepackage{geometry}
      \geometry{top=2cm,bottom=2cm,left=3cm,right=2cm}
      \begin{document}
      Texto.
      \end{document}`);
    expect(html).toContain('width: 49.3em');
    expect(html).toContain('font-size: 0.917em');
  });

  it('símbolos, href seguro e href perigoso neutralizado', () => {
    const html = render(String.raw`
      \begin{document}
      Grau: 30\textdegree{}C, $\alpha$ e \checkmark.
      \href{https://example.com}{site}
      \href{javascript:alert(1)}{clique}
      \url{https://example.com/a}
      \end{document}`);
    expect(html).toContain('30°C');
    expect(html).toContain('✓');
    expect(html).toContain('href="https://example.com"');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('clique');
  });

  it('documento grande (milhares de linhas) renderiza sem travar', () => {
    const secoes = Array.from({ length: 120 }, (_, i) =>
      `\\section{Seção ${i + 1}}\nTexto da seção ${i + 1} com \\textbf{negrito} e $x_{${i}}$.\n`,
    ).join('\n');
    const html = render(`\\begin{document}\n${secoes}\\end{document}`);
    expect(html).toContain('Seção 120');
    expect(html).toContain('>120</span>');
  });
});

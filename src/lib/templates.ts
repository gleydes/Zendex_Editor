import type { LanguageId } from './languages';

/**
 * Modelos de documento novo (Fase 3): poucos e bons, em pt-BR,
 * voltados ao uso do professor (artigo, relatório, aula, prova) e
 * aos códigos que ele ensina. Cada modelo abre numa aba nova.
 */

export interface DocumentTemplate {
  id: string;
  label: string;
  description: string;
  language: LanguageId;
  fileName: string;
  content: string;
}

export const TEMPLATES: readonly DocumentTemplate[] = [
  {
    id: 'artigo-academico',
    label: 'Artigo acadêmico (Markdown)',
    description: 'Estrutura de artigo com resumo, seções e referências',
    language: 'markdown',
    fileName: 'artigo.md',
    content: `# Título do artigo

**Autor:** Seu nome — Instituição
**E-mail:** seu.email@instituicao.edu.br

## Resumo

Escreva aqui o resumo em um parágrafo: problema, método, resultados e conclusão.

**Palavras-chave:** palavra1; palavra2; palavra3.

## 1. Introdução

Contextualize o problema e apresente o objetivo do trabalho.

## 2. Fundamentação teórica

Revise os conceitos e trabalhos relacionados.

## 3. Metodologia

Descreva como o estudo foi conduzido.

## 4. Resultados e discussão

Apresente os resultados. Fórmulas entram com LaTeX: $E = mc^2$.

## 5. Considerações finais

Conclua e aponte trabalhos futuros.

## Referências

- AUTOR, A. *Título da obra*. Cidade: Editora, ano.
`,
  },
  {
    id: 'relatorio-latex',
    label: 'Relatório (LaTeX)',
    description: 'Documento LaTeX completo, pronto para compilar',
    language: 'latex',
    fileName: 'relatorio.tex',
    content: `\\documentclass[12pt,a4paper]{article}
\\usepackage[utf8]{inputenc}
\\usepackage[brazil]{babel}
\\usepackage{amsmath}

\\title{Título do relatório}
\\author{Seu nome}
\\date{\\today}

\\begin{document}

\\maketitle

\\section{Introdução}

Escreva aqui a introdução do relatório.

\\section{Desenvolvimento}

Texto com \\textbf{negrito}, \\textit{itálico} e fórmula:

\\begin{equation}
  x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}
\\end{equation}

\\section{Conclusão}

Conclua o relatório aqui.

\\end{document}
`,
  },
  {
    id: 'aula-markdown',
    label: 'Aula / apresentação (Markdown)',
    description: 'Roteiro de aula com objetivos, tópicos e exercícios',
    language: 'markdown',
    fileName: 'aula.md',
    content: `# Aula — Título do tema

**Disciplina:** Nome da disciplina · **Turma:** 0000

## Objetivos de aprendizagem

Ao final da aula, o aluno será capaz de:

- Objetivo 1
- Objetivo 2

## Conteúdo

### 1. Primeiro tópico

Explique o conceito com um exemplo:

\`\`\`python
print("Olá, turma!")
\`\`\`

### 2. Segundo tópico

Continue a explicação.

## Exercícios

1. Primeiro exercício.
2. Segundo exercício.

## Referências

- Material de apoio da disciplina.
`,
  },
  {
    id: 'prova-markdown',
    label: 'Prova / lista de exercícios (Markdown)',
    description: 'Cabeçalho de prova com questões numeradas',
    language: 'markdown',
    fileName: 'prova.md',
    content: `# Avaliação — Nome da disciplina

**Aluno(a):** ________________________________________  **Turma:** ________
**Data:** ____/____/________  **Nota:** ________

---

**Questão 1 (2,0 pontos).** Enunciado da primeira questão.

**Questão 2 (2,0 pontos).** Enunciado da segunda questão.

**Questão 3 (3,0 pontos).** Enunciado da terceira questão.

**Questão 4 (3,0 pontos).** Enunciado da quarta questão.

---

*Boa prova!*
`,
  },
  {
    id: 'html-basico',
    label: 'Página HTML básica',
    description: 'Estrutura HTML5 com CSS embutido',
    language: 'html',
    fileName: 'pagina.html',
    content: `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Título da página</title>
    <style>
      body { font-family: system-ui, sans-serif; margin: 2rem; }
    </style>
  </head>
  <body>
    <h1>Olá, mundo!</h1>
    <p>Comece a editar esta página.</p>
  </body>
</html>
`,
  },
  {
    id: 'script-python',
    label: 'Script Python',
    description: 'Estrutura com função principal e ponto de entrada',
    language: 'python',
    fileName: 'script.py',
    content: `"""Descrição do script."""


def main() -> None:
    print("Olá, mundo!")


if __name__ == "__main__":
    main()
`,
  },
  {
    id: 'programa-csharp',
    label: 'Programa C# (console)',
    description: 'Programa de console com top-level statements',
    language: 'csharp',
    fileName: 'Program.cs',
    content: `// Programa de console em C#
using System;

Console.WriteLine("Olá, mundo!");
`,
  },
  {
    id: 'programa-c',
    label: 'Programa C',
    description: 'Estrutura mínima em C com main',
    language: 'c',
    fileName: 'programa.c',
    content: `#include <stdio.h>

int main(void) {
    printf("Olá, mundo!\\n");
    return 0;
}
`,
  },
];

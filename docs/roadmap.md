# Roadmap do ZendeX Editor

Plano de evolução aprovado em 17/12/2026, em três fases executadas em
sequência, cada uma entregue como PR para revisão e merge.

## Fase 1 — Fundação (esta entrega, v0.3.0)

- **Segurança**: todo o HTML do preview/PDF sanitizado com DOMPurify;
  KaTeX com `trust: false`; estilos embutidos restritos às propriedades
  que o KaTeX usa. Abrir um `.md`/`.tex` de terceiro não executa script.
- **Dependências**: removidos 11 pacotes não usados (dnd-kit, Supabase,
  Recharts, React Router, Framer Motion, canvas-confetti, date-fns,
  uuid e tipos órfãos). Restam só as bibliotecas realmente importadas.
- **Performance**: KaTeX (JS + CSS + fontes) e o modal de
  cabeçalho/rodapé carregados sob demanda. Documento sem fórmula não
  baixa o KaTeX.
- **Qualidade**: testes unitários com Vitest (sanitização/XSS,
  renderização, cabeçalho/rodapé, smoke test do App), ESLint flat
  config e CI no GitHub Actions (typecheck + lint + testes + build).
- **Stack atualizada**: React 19, Vite 8, TypeScript 6, lucide-react 1,
  Tailwind 4.3. (TypeScript 7 ficou de fora por enquanto: o
  typescript-eslint ainda não o suporta.)
- **Versão sincronizada**: `package.json` e o cache do service worker
  na mesma versão, com teste garantindo a sincronia.

## Fase 2 — Núcleo do editor (esta entrega, v0.5.0)

- **CodeMirror 6** no lugar do textarea puro: syntax highlighting com
  tema ZendeX claro/escuro, numeração de linhas, dobra de código,
  parênteses correspondentes e fechamento automático, indentação,
  busca/substituição, seleção múltipla e histórico de desfazer íntegro
  (as inserções da toolbar e do menu Editar são transações do editor).
- **Editor multi-linguagem, estilo Sublime**: Markdown, LaTeX, HTML,
  CSS, JavaScript, TypeScript/TSX, Python, C, C++, C#, Java, Rust,
  JSON, XML, SQL, PHP, Go e texto. Cada suporte de sintaxe é um chunk
  carregado sob demanda; a linguagem é detectada pela extensão ao abrir
  (web, PWA, desktop, associação e arrastar-e-soltar) e pode ser trocada
  no menu Exibir ou na barra de status. Markdown/LaTeX mantêm preview,
  PDF limpo e cabeçalho/rodapé; HTML tem preview em iframe isolado, sem
  executar scripts; código abre só no editor.
- **Slots de documento**: Markdown, LaTeX e código têm conteúdo, nome e
  estado de alterações próprios, com migração do autosave antigo sem
  perda. Salvar nunca grava um slot no arquivo de outro.
- **Rolagem sincronizada** editor ↔ preview (Markdown/LaTeX, desligável
  no menu Exibir) e **highlight nos blocos de código** do preview/PDF
  (highlight.js sob demanda, sanitização DOMPurify mantida).
- Associação de extensões de código no desktop Tauri, com a mesma lista
  validada no Rust.

Ficaram para depois, de propósito: o pipeline de renderização novo
(remark/rehype) e a quebra do `App.tsx` em módulos — o comportamento do
preview/PDF foi preservado nesta fase para a troca do editor ser
revisável isoladamente.

## Fase 3 — Produto (esta entrega, v0.6.0)

- **Múltiplos documentos em abas**, persistidos em IndexedDB (sem o
  teto de ~5 MB do localStorage), com migração sem perda dos slots da
  Fase 2, reordenação por arrastar, clique do meio para fechar,
  Ctrl+Tab/Ctrl+W e foco na aba já aberta ao reabrir um arquivo desktop.
- **Zoom com Ctrl+roda do mouse** no editor e no preview (independentes
  e persistidos), Ctrl++/Ctrl+-/Ctrl+0 e indicador na barra de status.
- **Cores conforme a linguagem**: cor-assinatura por linguagem no
  highlight do CodeMirror e nos detalhes da interface (aba ativa,
  barra de status, seletor), nos temas claro e escuro.
- **Imagens embutidas** (colar/arrastar, data URI com limite de 2 MB),
  completas no preview, no PDF e no HTML exportado.
- **Exportar HTML** autossuficiente (CSS embutido, fórmulas
  renderizadas, highlight, sem JavaScript) além do PDF.
- **Sumário automático** clicável (Markdown/LaTeX) e **templates**
  acadêmicos/de aula (artigo, relatório LaTeX, aula, prova, HTML,
  Python, C#, C).

Ficaram para depois: biblioteca de documentos recentes, revisão de
acessibilidade/PWA (Workbox), pipeline remark/rehype, quebra do
`App.tsx` em módulos, assinatura digital do desktop, auto-update e
fontes do KaTeX embutidas no HTML exportado.

## Desktop — Tauri implementado e validado no Windows (v0.4.0)

Fato registrado: a versão desktop anterior era um **executável Electron
gerado fora deste repositório** e a abertura levava **quase 1 minuto**.
O usuário aprovou migrar o desktop para **Tauri** depois da Fase 1,
reaproveitando este front-end:

- **Instalador NSIS** e **versão portable** (executável único), ambos
  com binário pequeno (poucos MB, usando o WebView do sistema em vez de
  embutir o Chromium) e abertura rápida — a meta é sair de ~1 min para
  poucos segundos.
- **Associação de extensões** `.md`/`.tex` (e, com a Fase 2, as de
  código) para abrir documentos com dois cliques.
- **Abrir/salvar nativos** via diálogos e sistema de arquivos do Tauri,
  substituindo os contornos da File System Access API do navegador.
- O mesmo código continua servindo web/PWA; o Tauri entra como casca
  desktop em `src-tauri/`, sem fork do editor.

Ordem sugerida: Fase 1 → casca Tauri (validação rápida de startup e
tamanho) → Fase 2 → Fase 3. A casca pode andar em paralelo à Fase 2,
desde que o front não mude de forma incompatível no meio do caminho.

Estado: a casca Tauri 2 foi implementada em `src-tauri/` (instalador NSIS
em pt-BR, portable, associação de extensões, instância única,
abrir/salvar nativos, arrastar-e-soltar), com a camada
`src/lib/desktop.ts` no front e o guia completo em `docs/desktop.md`.
O primeiro build Windows local foi feito e o usuário confirmou que roda
muito mais rápido que o Electron. Na Fase 2 a associação passou a cobrir
também as extensões de código.

## Correção — Preview LaTeX de documento (v0.6.2)

O conversor LaTeX por regex só cobria fragmentos: um `.tex` acadêmico
completo (capa `titlepage`, cores próprias, tabela de requisitos)
aparecia com comandos crus no preview. Entrou um **parser de documento
com pilha de grupos/ambientes** (`src/lib/latex.ts`) e o preview passou
a ser **estilo Overleaf**: folhas A4 sobre fundo neutro, margens fiéis
ao `geometry`, serifada com justificação/hifenização pt-BR e recuo de
parágrafo, capa como página própria, quebras visíveis entre folhas,
numeração de página e zoom escalando a folha inteira. Cobre
`\definecolor`/`\newcommand`, tamanhos/cores, seções numeradas,
sumário gerado, listas, `tabular`/`longtable` com `\rowcolor`,
figuras/tabelas com legenda, equações numeradas via KaTeX, referências,
citações/bibliografia e notas de rodapé — consistente no preview, no
PDF e no HTML exportado.

Limites honestos: não é um compilador TeX — TikZ vira aviso, pacotes
exóticos degradam para o conteúdo do argumento, floats não flutuam
para o topo da página e a paginação segue as quebras explícitas do
documento (não quebra folhas automaticamente por altura do texto).
**Motor TeX real em WASM** (SwiftLaTeX/BusyTeX) daria fidelidade total,
mas custa dezenas de MB de download/cache e segundos de inicialização
do motor — incompatível hoje com a abertura rápida (PWA/desktop leve);
fica registrado como fase futura opcional, idealmente sob demanda e
só para documentos LaTeX.

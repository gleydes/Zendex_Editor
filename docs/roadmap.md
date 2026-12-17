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

## Fase 2 — Núcleo do editor

- **CodeMirror 6** no lugar do textarea puro: syntax highlighting,
  numeração de linhas, dobra de código, busca/substituição de verdade
  e histórico de desfazer íntegro (as inserções da toolbar hoje quebram
  o undo do navegador).
- **Editor multi-linguagem, estilo Sublime**: além de Markdown e LaTeX,
  abrir e editar HTML, Python, C, C++, C#, JavaScript/TypeScript, Java,
  Rust e outras linguagens, com os pacotes de linguagem do CodeMirror
  carregados sob demanda (só a linguagem do arquivo aberto entra no
  bundle da sessão). Para código, o painel lateral vira saída/estrutura
  conforme a linguagem; preview renderizado continua para Markdown,
  LaTeX e HTML.
- **Rolagem sincronizada** entre editor e preview.
- **Pipeline de renderização** no lugar das regex atuais
  (remark/rehype + KaTeX), corrigindo os casos frágeis conhecidos:
  aninhamento em LaTeX, `$$` versus `$`, preço em dólar virando fórmula
  no Markdown, highlight de blocos de código, sumário com âncoras.
- Quebrar o `App.tsx` monolítico em módulos (documento, arquivos,
  menus, atalhos).

## Fase 3 — Produto

- **Múltiplos documentos** com abas, persistidos em IndexedDB (sem o
  teto de ~5 MB do localStorage), com biblioteca de documentos recentes.
- **Imagens embutidas** no documento (arrastar/soltar e colar), para o
  PDF sair completo sem depender de arquivo externo.
- **Exportar HTML** (arquivo único, com estilos embutidos) além do PDF.
- **Templates** acadêmicos e de aula (artigo, relatório, lista de
  exercícios, prova) com cabeçalho/rodapé pré-configurados.
- Revisão de acessibilidade (rótulos nos botões de ícone, foco visível,
  contraste) e do PWA (estratégia de cache com Workbox ou equivalente).

## Desktop — Tauri implementado (v0.4.0), aguardando primeiro build Windows

Fato registrado: a versão desktop atual é um **executável Electron
gerado fora deste repositório** (não há Electron nem Tauri no repo) e a
abertura leva **quase 1 minuto**. O usuário aprovou migrar o desktop
para **Tauri** depois da Fase 1, reaproveitando este front-end:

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
`src/lib/desktop.ts` no front e o guia completo em `docs/desktop.md` —
incluindo o conteúdo do workflow de release para adicionar pelo site do
GitHub. Falta o primeiro build no Windows (local ou pelo workflow) para
medir tamanho/startup reais e aposentar o Electron de vez.

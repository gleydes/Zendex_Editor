# ZendeX Editor

Editor de **Markdown**, **LaTeX**, **HTML** e **código** (Python, C, C++,
C#, Java, Rust e mais), com preview em tempo real para documentos, feito em
React + TypeScript + Vite + Tailwind CSS. Funciona no navegador, pode ser
**instalado como aplicativo (PWA)** com uso offline depois da primeira
visita e tem **versão desktop Windows (Tauri 2)** com instalador e
portable leves — ver [`docs/desktop.md`](docs/desktop.md).

## Funcionalidades

- **Menu clássico de editor**: Arquivo, Editar, Exibir e Ajuda.
  - *Arquivo*: Novo (Markdown, LaTeX ou código), Abrir..., Salvar, Salvar
    como..., Fechar documento, Exportar na extensão atual, Gerar PDF...
    e Cabeçalho e rodapé... (documentos Markdown/LaTeX) e, quando o
    navegador oferece, Instalar aplicativo.
  - *Editar*: Desfazer, Refazer, Recortar, Copiar, Colar, Selecionar tudo,
    Buscar... e Buscar e substituir...
  - *Exibir*: Editor / Dividido / Preview, rolagem sincronizada, linguagem
    do editor e tema escuro.
  - *Ajuda*: atalhos de teclado e sobre o ZendeX.
- **Editor CodeMirror 6 multi-linguagem** (estilo Sublime): highlight,
  linhas numeradas, dobra de código, parênteses correspondentes,
  busca/substituição, seleção múltipla e histórico de desfazer íntegro
  (inclusive das inserções da toolbar). Linguagens: Markdown, LaTeX,
  HTML, CSS, JavaScript, TypeScript/TSX, Python, C, C++, C#, Java, Rust,
  JSON, XML, SQL, PHP, Go e texto — cada suporte de sintaxe é carregado
  sob demanda. A linguagem é detectada pela extensão e pode ser trocada
  no menu Exibir ou na barra de status.
- **Abrir e salvar de verdade**: aceita documentos e código nas extensões
  acima (a linguagem troca sozinha conforme a extensão). Em navegadores com a
  File System Access API (Chrome/Edge), o arquivo aberto é salvo **no mesmo
  arquivo**; nos demais, salvar baixa o arquivo com o nome atual.
- **Nome do documento e indicador de alterações** (●) no cabeçalho e na
  barra de status, com confirmação antes de descartar alterações não salvas.
- **Salvamento automático no navegador** (`localStorage`): os buffers de
  Markdown, LaTeX e código, nomes, linguagem, vista, rolagem sincronizada
  e tema são restaurados ao recarregar (autosave antigo é migrado).
- **Preview em tempo real**: Markdown com GitHub Flavored Markdown, fórmulas
  KaTeX, highlight nos blocos de código e **rolagem sincronizada** com o
  editor; LaTeX renderizado; HTML em iframe isolado, sem executar scripts
  do arquivo aberto. Arquivos de código abrem só no editor.
- **Gerar PDF limpo, estilo Notion** (Arquivo → Gerar PDF... ou Ctrl+P):
  o PDF traz só o documento renderizado — sem menu, editor ou tema escuro —,
  em página A4 com margens confortáveis, tipografia limpa e texto
  selecionável. O nome sugerido do arquivo é o nome do documento.
- **Cabeçalho e rodapé personalizados** (Arquivo → Cabeçalho e rodapé...):
  gerador com campos à esquerda, centro e direita para cabeçalho e rodapé,
  repetidos em todas as páginas do PDF, com linha separadora opcional,
  tamanho de fonte, numeração "Página X de Y", modelos rápidos (Acadêmico,
  Simples, Limpar) e pré-visualização da página. Os campos aceitam as
  variáveis `{titulo}`, `{arquivo}`, `{data}` e `{modo}`, substituídas na
  geração. A configuração fica salva no navegador.
- **Barras de ferramentas** de formatação Markdown e de símbolos/estruturas
  LaTeX, contadores de linhas/palavras/caracteres e tema claro/escuro.
- **PWA instalável**: manifest + service worker próprios, sem plugin extra.
- **Desktop Windows (Tauri 2)**: instalador NSIS em português e executável
  portable de poucos MB (WebView2 do sistema, sem Chromium embutido),
  associação de documentos e extensões de código, instância única,
  abrir/salvar nativos e arrastar-e-soltar. Detalhes, pré-requisitos e o
  workflow de release em [`docs/desktop.md`](docs/desktop.md).
- **Preview seguro**: o HTML renderizado é sanitizado (DOMPurify) e o
  KaTeX roda com `trust: false` — abrir documento de terceiro não
  executa script na página.
- **Carregamento sob demanda**: KaTeX só quando há fórmula, highlight do
  preview só quando há bloco de código, e o suporte de sintaxe de cada
  linguagem só quando ela é aberta.

### Atalhos

| Atalho | Ação |
| --- | --- |
| Ctrl+O | Abrir documento |
| Ctrl+S | Salvar |
| Ctrl+Shift+S | Salvar como |
| Ctrl+P | Gerar PDF (Markdown/LaTeX) |
| Ctrl+F | Buscar no editor |
| Ctrl+H | Buscar e substituir |
| Ctrl+/ | Comentar/descomentar linha |
| Alt+clique | Cursor adicional |
| Ctrl+B / Ctrl+I | Negrito / itálico (Markdown) |
| Ctrl+Z / Ctrl+Y | Desfazer / refazer |
| Esc | Fechar menu ou janela |

> Ctrl+N (novo) e Ctrl+W (fechar) pertencem ao navegador e não podem ser
> interceptados pela página; use o menu Arquivo para essas ações.

## Como rodar

Pré-requisito: Node.js 20+.

```bash
npm install     # instala as dependências
npm run dev     # desenvolvimento, em http://localhost:3000
npm run build   # build de produção em dist/
npm run desktop:dev    # app desktop Tauri (requer Rust; ver docs/desktop.md)
npm run desktop:build  # instalador NSIS + executável portable (Windows)
npm run typecheck
npm run lint    # ESLint
npm test        # testes unitários (Vitest)
```

O CI (`.github/workflows/ci.yml`) roda typecheck, lint, testes e build
a cada push na `main` e em todo pull request.

Para testar o build (necessário para o PWA, pois o service worker só é
registrado em produção):

```bash
npm run build
npx vite preview
```

## Como instalar como aplicativo (PWA)

1. Sirva o build de produção em HTTPS (ou `localhost`, que também é aceito).
2. Abra no Chrome/Edge: use **Arquivo → Instalar aplicativo** dentro do
   ZendeX, ou o ícone de instalação na barra de endereços.
3. No Android, o Chrome oferece "Instalar app" / "Adicionar à tela inicial".
   No iPhone/iPad (Safari): Compartilhar → "Adicionar à Tela de Início".

Depois de instalado, o ZendeX abre em janela própria e funciona offline
(o documento continua salvo automaticamente no aparelho).

## Identidade visual

A marca é **ZendeX** (com X maiúsculo): wordmark glitch Variação 4, ícone
"Z" gradiente ciano→roxo Variação 3, visual **dark-first** (o app abre no
tema escuro). Documento completo em
[`docs/identidade-visual.md`](docs/identidade-visual.md), com os brand boards
de referência em `docs/brand/`.

| Cor | Hex | Uso |
| --- | --- | --- |
| Neon Cyan | `#00F0FF` | Cor primária: logo, cursor, foco, elementos ativos |
| Electric Purple | `#A855F7` | Gradientes, destaques, hovers |
| Deep Charcoal | `#121218` | Fundo principal (dark-first) |
| Near Black | `#0A0A0F` | Camadas profundas, fundo do ícone |
| Soft White | `#E8E8F0` | Texto sobre fundo escuro |
| Slate Gray | `#8A8A9E` | Texto secundário e bordas |

Gradiente de marca: `#00F0FF → #A855F7` em 135°. Tipografia: **Inter** na
interface e **JetBrains Mono** nas áreas de edição.

Assets (SVG com a arte embutida, recortados das artes originais):

| Arquivo | Uso |
| --- | --- |
| `public/icons/icon.svg` | Ícone do app / favicon |
| `public/icons/maskable.svg` | Ícone adaptável (Android, margem maior) |
| `public/brand/logo-zendex-dark.svg` | Logo para fundo escuro (cabeçalho no tema escuro) |
| `public/brand/logo-zendex-light.svg` | Logo para fundo claro (cabeçalho no tema claro) |

Ao trocar qualquer arte, suba a versão em `package.json` **e** a do
cache em `public/sw.js` (`CACHE = 'zendex-editor-vX.Y.Z'`, mesma versão)
para os aparelhos já instalados pegarem os arquivos novos. Há um teste
que falha se as duas versões dessincronizarem.

## Estrutura

```
src/
  App.tsx                 # documento, menus, atalhos, autosave, instalação PWA
  components/
    MenuBar.tsx           # barra de menus Arquivo/Editar/Exibir/Ajuda
    CodeEditor.tsx        # CodeMirror 6 (tema ZendeX, linguagens sob demanda)
    Editor.tsx            # painel Markdown sobre o CodeEditor
    Preview.tsx           # painel de preview Markdown (tela)
    DocumentContent.tsx   # documento renderizado (preview + PDF)
    HeaderFooterModal.tsx # gerador de cabeçalho/rodapé do PDF
    Toolbar.tsx           # formatação Markdown
    LatexEditor.tsx       # painel LaTeX sobre o CodeEditor
    HtmlPreview.tsx       # preview HTML em iframe isolado (sem scripts)
    LatexPreview.tsx      # painel de preview LaTeX (tela)
    LatexToolbar.tsx      # símbolos e estruturas LaTeX
    StatusBar.tsx         # arquivo, estado, contadores, linguagem, exportar
  hooks/
    useMarkdown.ts        # documento Markdown padrão
    useLatex.ts           # documento LaTeX padrão
  lib/
    languages.ts          # registro de linguagens (detecção + loaders)
    documentState.ts      # slots Markdown/LaTeX/código + migração do autosave
    editorCommands.ts     # transações da toolbar/menu sobre o CodeMirror
    headerFooter.ts       # configuração e variáveis do cabeçalho/rodapé
    renderDocument.ts     # Markdown/LaTeX -> HTML sanitizado (DOMPurify)
    desktop.ts            # camada Tauri: abrir/salvar nativos (web intacta)
src-tauri/                  # casca desktop Tauri 2 (Rust, NSIS, portable)
public/
  manifest.webmanifest    # manifesto do PWA
  sw.js                   # service worker (cache do app, uso offline)
  icons/                  # ícone do app (Z Variação 3)
  brand/                  # logos ZendeX (fundo escuro/claro)
docs/
  roadmap.md              # fases de evolução e estado do desktop (Tauri)
  desktop.md              # guia do app desktop + workflow de release
  identidade-visual.md    # documento da marca
  brand/                  # brand boards de referência
```

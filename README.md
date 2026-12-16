# Zendex Editor

Editor de **Markdown** e **LaTeX** com preview em tempo real, feito em
React + TypeScript + Vite + Tailwind CSS. Funciona no navegador e pode ser
**instalado como aplicativo (PWA)**, com uso offline depois da primeira visita.

## Funcionalidades

- **Menu clássico de editor**: Arquivo, Editar, Exibir e Ajuda.
  - *Arquivo*: Novo, Abrir..., Salvar, Salvar como..., Fechar documento,
    Exportar (.md/.tex conforme o modo), Imprimir e, quando o navegador
    oferece, Instalar aplicativo.
  - *Editar*: Desfazer, Refazer, Recortar, Copiar, Colar, Selecionar tudo
    e Buscar...
  - *Exibir*: Editor / Dividido / Preview, Markdown / LaTeX e tema escuro.
  - *Ajuda*: atalhos de teclado e sobre o Zendex.
- **Abrir e salvar de verdade**: aceita `.md`, `.markdown`, `.tex` e `.txt`
  (o modo troca sozinho conforme a extensão). Em navegadores com a
  File System Access API (Chrome/Edge), o arquivo aberto é salvo **no mesmo
  arquivo**; nos demais, salvar baixa o arquivo com o nome atual.
- **Nome do documento e indicador de alterações** (●) no cabeçalho e na
  barra de status, com confirmação antes de descartar alterações não salvas.
- **Salvamento automático no navegador** (`localStorage`): conteúdo Markdown
  e LaTeX, nome do arquivo, modo, vista e tema são restaurados ao recarregar.
- **Preview em tempo real**: Markdown com GitHub Flavored Markdown e fórmulas
  LaTeX renderizadas com KaTeX nos dois modos.
- **Barras de ferramentas** de formatação Markdown e de símbolos/estruturas
  LaTeX, contadores de linhas/palavras/caracteres e tema claro/escuro.
- **PWA instalável**: manifest + service worker próprios, sem plugin extra.

### Atalhos

| Atalho | Ação |
| --- | --- |
| Ctrl+O | Abrir documento |
| Ctrl+S | Salvar |
| Ctrl+Shift+S | Salvar como |
| Ctrl+P | Imprimir |
| Ctrl+F | Buscar no documento |
| Ctrl+B / Ctrl+I | Negrito / itálico (Markdown) |
| Ctrl+Z / Ctrl+Y | Desfazer / refazer |
| Esc | Fechar menu ou janela |

> Ctrl+N (novo) e Ctrl+W (fechar) pertencem ao navegador e não podem ser
> interceptados pela página; use o menu Arquivo para essas ações.

## Como rodar

Pré-requisito: Node.js 18+.

```bash
npm install     # instala as dependências
npm run dev     # desenvolvimento, em http://localhost:3000
npm run build   # build de produção em dist/
npm run typecheck
```

Para testar o build (necessário para o PWA, pois o service worker só é
registrado em produção):

```bash
npm run build
npx vite preview
```

## Como instalar como aplicativo (PWA)

1. Sirva o build de produção em HTTPS (ou `localhost`, que também é aceito).
2. Abra no Chrome/Edge: use **Arquivo → Instalar aplicativo** dentro do
   Zendex, ou o ícone de instalação na barra de endereços.
3. No Android, o Chrome oferece "Instalar app" / "Adicionar à tela inicial".
   No iPhone/iPad (Safari): Compartilhar → "Adicionar à Tela de Início".

Depois de instalado, o Zendex abre em janela própria e funciona offline
(o documento continua salvo automaticamente no aparelho).

## Ícones e arte

Os ícones atuais em `public/icons/` são **provisórios** (um "Z" dourado sobre
fundo escuro). Quando a arte final estiver pronta, basta substituir os
arquivos mantendo os mesmos nomes e tamanhos:

| Arquivo | Tamanho | Uso |
| --- | --- | --- |
| `public/icons/icon.svg` | vetorial | ícone padrão / favicon |
| `public/icons/maskable.svg` | vetorial | ícone adaptável (Android; deixe margem de segurança ao redor do desenho) |

Se os nomes ou tamanhos mudarem, ajuste também `public/manifest.webmanifest`
e os links de ícone no `index.html`. Ao trocar a arte, vale subir a versão do
cache em `public/sw.js` (`CACHE = 'zendex-editor-vX.Y.Z'`) para os aparelhos
já instalados pegarem os ícones novos.

## Estrutura

```
src/
  App.tsx                 # documento, menus, atalhos, autosave, instalação PWA
  components/
    MenuBar.tsx           # barra de menus Arquivo/Editar/Exibir/Ajuda
    Editor.tsx            # textarea Markdown
    Preview.tsx           # preview Markdown + KaTeX
    Toolbar.tsx           # formatação Markdown
    LatexEditor.tsx       # textarea LaTeX
    LatexPreview.tsx      # preview LaTeX
    LatexToolbar.tsx      # símbolos e estruturas LaTeX
    StatusBar.tsx         # arquivo, estado salvo, contadores, exportar
  hooks/
    useMarkdown.ts
    useLatex.ts
public/
  manifest.webmanifest    # manifesto do PWA
  sw.js                   # service worker (cache do app, uso offline)
  icons/                  # ícones do aplicativo (substituir pela arte final)
```

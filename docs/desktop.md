# ZendeX Desktop (Tauri 2)

A versão desktop do ZendeX é uma casca **Tauri 2** (`src-tauri/`) sobre o
mesmo front-end React da versão web/PWA — sem fork do editor. Ela substitui
o executável Electron gerado fora deste repositório, cuja abertura levava
quase 1 minuto: o Tauri usa o **WebView2 do próprio Windows** em vez de
embutir um Chromium, então o binário fica em poucos MB e a abertura cai
para poucos segundos.

O que a casca desktop adiciona:

- **Instalador NSIS** em português (instalação por usuário, sem pedir
  administrador) e **executável portable** único, sem autoextração.
- **Associação de extensões** de documentos e código (`.md`, `.tex`,
  `.html`, `.py`, `.cs`, `.rs` e as demais linguagens da Fase 2): duplo
  clique abre o arquivo já na linguagem certa.
- **Instância única**: abrir outro documento com o app rodando reaproveita
  a janela existente.
- **Abrir / Salvar / Salvar como / Exportar nativos**, pelos diálogos e
  pelo sistema de arquivos do Windows. Salvar grava no mesmo arquivo.
- **Arrastar-e-soltar** um documento na janela para abrir.
- **Título da janela** com o nome do documento e `●` quando há alterações
  não salvas.

Na web/PWA nada muda: a camada `src/lib/desktop.ts` detecta o ambiente e o
App mantém os fluxos do navegador fora do Tauri.

## Pré-requisitos no Windows

1. **Node.js 20+** e npm.
2. **Rust** (toolchain estável, via [rustup](https://rustup.rs/)).
3. **Microsoft C++ Build Tools** (Visual Studio Build Tools com a carga
   "Desenvolvimento para desktop com C++").
4. **WebView2 Runtime** — já vem no Windows 10/11 atualizados; o
   instalador baixa o bootstrapper se ele não estiver presente
   (`webviewInstallMode: downloadBootstrapper`, silencioso, para o
   instalador continuar pequeno).

## Rodar em desenvolvimento

```powershell
npm install
npm run tauri icon public/icons/icon.svg   # gera src-tauri/icons/* (uma vez)
npm run desktop:dev                        # Vite + janela Tauri, com HMR
```

Os ícones são **gerados** a partir de `public/icons/icon.svg` (identidade
oficial) e não são versionados: o fluxo de PR atual não sobe binários.
Rode o comando de ícones uma vez após clonar — e de novo se a arte mudar.
O workflow de release abaixo faz o mesmo antes de compilar.

## Gerar instalador e portable localmente

```powershell
npm run desktop:build
```

Saídas em `src-tauri/target/release/`:

- `bundle/nsis/ZendeX_<versão>_x64-setup.exe` — instalador NSIS;
- `ZendeX.exe` — o executável avulso é a **versão portable**: copie para
  onde quiser e execute, sem instalar. (Ele depende do WebView2 do
  sistema, presente no Windows 10/11 atualizados.)

> Os binários ainda **não são assinados digitalmente**, então o
> SmartScreen pode avisar na primeira execução ("Mais informações" →
> "Executar assim mesmo"). Assinatura é um passo futuro, quando houver
> certificado.

## Release pelo GitHub Actions (adicionar pelo site)

O arquivo `.github/workflows/release.yml` **não pôde ser subido pelo
fluxo de PR do agente** (o app do GitHub usado por ele não tem permissão
`workflows` — mesmo caso do `ci.yml`). Para ativar: no site do GitHub,
crie o arquivo `.github/workflows/release.yml` na branch `main` com o
conteúdo completo abaixo. Ele roda manualmente (aba **Actions → Release
desktop → Run workflow**) ou ao publicar uma tag `v*`, compila no Windows
e entrega instalador + portable como artefatos (e anexa à release, no
caso de tag).

```yaml
name: Release desktop

on:
  workflow_dispatch:
  push:
    tags:
      - "v*"

permissions:
  contents: write

jobs:
  build-windows:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - uses: dtolnay/rust-toolchain@stable

      - uses: swatinem/rust-cache@v2
        with:
          workspaces: src-tauri

      - run: npm ci

      # Ícones gerados da identidade oficial (não versionados).
      - run: npm run tauri icon public/icons/icon.svg

      # Valida o front antes de gastar tempo compilando o Rust.
      - run: npm run typecheck
      - run: npm run lint
      - run: npm test

      - name: Build Tauri (instalador NSIS + executável)
        run: npm run desktop:build

      - name: Preparar portable
        shell: pwsh
        run: |
          Copy-Item src-tauri/target/release/ZendeX.exe ZendeX-portable.exe

      - name: Publicar artefatos
        uses: actions/upload-artifact@v4
        with:
          name: zendex-windows
          path: |
            src-tauri/target/release/bundle/nsis/*-setup.exe
            ZendeX-portable.exe

      - name: Anexar à release (tags v*)
        if: startsWith(github.ref, 'refs/tags/')
        uses: softprops/action-gh-release@v2
        with:
          files: |
            src-tauri/target/release/bundle/nsis/*-setup.exe
            ZendeX-portable.exe
```

## Segurança (capabilities)

A janela principal recebe só o mínimo (`src-tauri/capabilities/default.json`):
diálogos de abrir/salvar, leitura/escrita de **texto** e título da janela.
Não há escopo amplo de sistema de arquivos: um caminho só pode ser lido ou
gravado depois de o usuário escolhê-lo no diálogo nativo, abri-lo pela
associação de extensões ou arrastá-lo para a janela — nesses dois últimos
casos quem libera exatamente aquele arquivo no escopo é o lado Rust, após
validar a extensão (`src-tauri/src/lib.rs`). A CSP da casca restringe
scripts à própria origem e libera apenas as fontes do Google Fonts e
imagens do documento.

## Validação

- Front: `npm run typecheck`, `npm run lint`, `npm test` e
  `npm run build` (também no CI, em Ubuntu, sem compilar Rust).
- `npm run tauri icon public/icons/icon.svg` gera os ícones a partir do
  SVG oficial.
- A compilação Rust e o instalador Windows são validados no primeiro
  build Windows (local ou pelo workflow de release acima): o ambiente de
  desenvolvimento do agente é Linux, sem toolchain Rust/WebView2.

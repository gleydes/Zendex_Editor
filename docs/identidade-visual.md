# Identidade Visual — ZendeX (Versão Final)

> **Status:** pacote finalizado com as escolhas do usuário — logo principal **Variação 4**, favicon **Variação 3**.

## 1. Conceito de Marca

**ZendeX** é um editor de textos, Markdown e LaTeX para quem leva código e escrita a sério. A identidade visual traduz três ideias centrais:

- **Zen** — clareza, foco, ausência de ruído. A interface escura reduz fadiga visual em sessões longas de escrita.
- **Tech futurista** — geometria afiada, brilho neon, estética de terminal/código.
- **X** — o desconhecido que se resolve, a variável do LaTeX, o ponto de encontro entre texto e matemática.

**Posicionamento visual:** dark-first com acentos neon. O brilho nunca é decorativo — ele marca o que importa (cursor, sintaxe, ações ativas), como num editor de código bem projetado.

## 2. Logo — versão final: **Variação 4** (escolha do usuário)

Wordmark "ZendeX" em sans-serif geométrica com **cortes glitch/segmentados** nas letras — estética de interferência digital que remete a código e terminal. É a variação mais ousada do conjunto e define a personalidade da marca: técnica, afiada, futurista.

### Versões entregues por fundo
- **Fundo escuro (padrão):** `public/brand/logo-zendex-dark.svg` — wordmark inteiro em neon ciano (#00F0FF) com glow sutil sobre charcoal (#121218). Uso: app, site dark, splash screen, materiais de marketing.
- **Fundo claro:** `public/brand/logo-zendex-light.svg` — letras em charcoal profundo (#121218) com o "X" final em neon ciano como assinatura. Uso: documentos, seções claras do site, impressos.

### Regras de aplicação
- Nunca aplicar glow neon sobre fundo claro — o brilho "some" no branco.
- Área de respiro mínima: igual à altura do "Z" em todos os lados.
- Tamanho mínimo do wordmark: 120 px de largura em tela (os cortes glitch perdem definição abaixo disso).
- Não distorcer, não rotacionar, não trocar as cores do wordmark.

## 3. Ícone / Favicon — versão final: **Variação 3** (escolha do usuário)

"Z" geométrico com gradiente ciano→roxo sobre fundo near black, com traços laterais que sugerem colchetes de código. Silhueta forte e reconhecível em 16×16 e 32×32 px.

### Exportações recomendadas
- **Favicon web:** 16, 32, 48 px (PNG) + SVG + `favicon.ico` multi-tamanho.
- **Ícone de app:** fundo #0A0A0F, "Z" centralizado com 20% de margem; cantos arredondados conforme guideline da plataforma (iOS: squircle; Android: adaptive icon com camadas).
- **Open Graph / redes:** usar o ícone sobre fundo charcoal com o wordmark v4 (versão escura) ao lado.

## 4. Paleta de Cores

| Cor | Hex | Uso |
|---|---|---|
| Neon Cyan | `#00F0FF` | Cor primária de marca: logo, cursor, links, foco, elementos ativos |
| Electric Purple | `#A855F7` | Cor secundária: gradientes, destaques de sintaxe, hovers, badges |
| Deep Charcoal | `#121218` | Fundo principal de app/site (dark-first) |
| Near Black | `#0A0A0F` | Fundo de camadas profundas: sidebar, modais, favicon |
| Soft White | `#E8E8F0` | Texto principal sobre fundo escuro |
| Slate Gray | `#8A8A9E` | Texto secundário, placeholders, bordas discretas |

**Proporção de uso (60/30/10):** 60% fundos charcoal/near black, 30% texto soft white/slate, 10% acentos neon (ciano + roxo). Neon em excesso mata o efeito — brilho é pontuação, não parágrafo.

**Gradiente de marca:** `#00F0FF → #A855F7` em 135°, usado no favicon v3, em CTAs principais e no "X" da versão clara do logo.

## 5. Tipografia

### Logo / Display
- O wordmark v4 é **customizado** (cortes glitch exclusivos). Para títulos de marketing que precisem ecoar o logo, usar uma geométrica angular como base: *Chakra Petch* ou *Rajdhani* (Bold), com cortes manuais nos terminais.
- Nunca recriar o wordmark com fontes prontas — o logo é asset vetorial único.

### Interface (UI)
- **Inter** (400/500/600) — neutra, excelente em telas, suporta bem a densidade de informação de um editor.
- Fallback de sistema: `-apple-system, Segoe UI, Roboto`.

### Código / Edição (Markdown & LaTeX)
- **JetBrains Mono** (400/500, ligaturas ativadas) — legibilidade superior em código, ligaturas para `=>`, `!=`, `->`; ótima para blocos LaTeX.
- Alternativa: **Fira Code**.

### Textos longos (docs, blog)
- **Inter** para tela; se houver versão impressa/PDF, considerar **Source Serif 4** para leitura estendida.

## 6. Aplicações

- **Interface do editor:** fundo #121218, painel lateral #0A0A0F, texto #E8E8F0, sintaxe com ciano (palavras-chave) e roxo (strings/variáveis), cursor ciano com glow de 2px.
- **Site:** hero escuro com o logo v4 (versão neon); seções claras usam a versão charcoal com "X" ciano.
- **Favicon:** Variação 3, exportar em 16/32/48 px + SVG.
- **Ícone de app:** Variação 3 com fundo #0A0A0F e margem de 20%.

## 7. Arquivos do pacote final

**Escolhas finais (usuário):**
- Logo principal: Variação 4 (wordmark glitch)
- Versão fundo escuro: `public/brand/logo-zendex-dark.svg`
- Versão fundo claro: `public/brand/logo-zendex-light.svg`
- Favicon/ícone: Variação 3 — `public/icons/icon.svg` e `public/icons/maskable.svg`

**Apoio:**
- Brand board tema escuro: 2 versões
- Brand board tema claro: 2 versões
- Variações alternativas de logo (v1–v3) e favicon (v1, v2, v4) mantidas como arquivo

Todas as imagens geradas com Qwen-Image 3.0 em qualidade 1K, conforme preferência do usuário.

## 8. Assets neste repositório

Os assets de imagem são **SVG com a arte embutida** (PNG/JPEG em base64 dentro
do `<image>`), recortados das artes originais sem a marca d'água do gerador:

| Arquivo | Uso |
|---|---|
| `public/icons/icon.svg` | Ícone do app / favicon (Z Variação 3 sobre #0A0A0F) |
| `public/icons/maskable.svg` | Ícone adaptável Android (margem de segurança maior) |
| `public/brand/logo-zendex-dark.svg` | Wordmark Variação 4 para fundo escuro (ciano neon) |
| `public/brand/logo-zendex-light.svg` | Wordmark Variação 4 para fundo claro (charcoal + X ciano) |
| `docs/brand/brand-board-escuro.svg` | Brand board de referência — tema escuro |
| `docs/brand/brand-board-claro.svg` | Brand board de referência — tema claro |

![Brand board tema escuro](brand/brand-board-escuro.svg)

![Brand board tema claro](brand/brand-board-claro.svg)

Aplicação no app: tema escuro como padrão (dark-first), Inter na interface,
JetBrains Mono nas áreas de edição, cursor ciano e gradiente ciano→roxo nos
elementos ativos. Ao trocar qualquer arte, suba a versão do cache em
`public/sw.js` para os aparelhos instalados receberem os arquivos novos.

import type { LanguageId } from './languages';

/**
 * Cores por linguagem (Fase 3, pedido do usuário).
 *
 * Cada linguagem tem uma cor-assinatura reconhecível (Python azul,
 * C# roxo, Rust laranja, JS amarelo...). A paleta de sintaxe do
 * CodeMirror é derivada dela: palavras-chave e destaques usam a
 * assinatura, e os demais papéis (string, número, tipo, tag) giram
 * em torno dela com variantes claras/escuras de contraste seguro
 * sobre a base charcoal (#1a1a22) ou branca do tema claro.
 *
 * A mesma assinatura colore o ponto da linguagem na barra de status,
 * a aba ativa e o seletor — trocar de linguagem recolore a interface
 * e o código na hora.
 */

export interface LanguagePalette {
  /** Cor-assinatura (detalhes de interface, nos dois temas). */
  accent: string;
  keyword: string;
  string: string;
  number: string;
  comment: string;
  function: string;
  type: string;
  tag: string;
  attribute: string;
  heading: string;
  link: string;
  meta: string;
}

interface LanguageColorDef {
  accent: string;
  dark: Omit<LanguagePalette, 'accent' | 'comment' | 'heading'>;
  light: Omit<LanguagePalette, 'accent' | 'comment' | 'heading'>;
}

// Assinaturas inspiradas nas cores oficiais/comuns de cada linguagem,
// ajustadas para legibilidade sobre charcoal e sobre branco.
const DEFS: Record<LanguageId, LanguageColorDef> = {
  markdown: {
    accent: '#00c8e0',
    dark: { keyword: '#00f0ff', string: '#7ee8c7', number: '#fbbf24', function: '#00f0ff', type: '#93c5fd', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#c084fc' },
    light: { keyword: '#0891b2', string: '#047857', number: '#b45309', function: '#0891b2', type: '#2563eb', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#9333ea' },
  },
  latex: {
    accent: '#a855f7',
    dark: { keyword: '#c084fc', string: '#7ee8c7', number: '#fbbf24', function: '#e9d5ff', type: '#93c5fd', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#a855f7' },
    light: { keyword: '#9333ea', string: '#047857', number: '#b45309', function: '#7c3aed', type: '#2563eb', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#9333ea' },
  },
  html: {
    accent: '#e34c26',
    dark: { keyword: '#ff7a59', string: '#ffd479', number: '#fbbf24', function: '#ffb199', type: '#93c5fd', tag: '#ff6b4a', attribute: '#ffc46b', link: '#7dd3fc', meta: '#f472b6' },
    light: { keyword: '#c2410c', string: '#b45309', number: '#b45309', function: '#9a3412', type: '#2563eb', tag: '#dc2626', attribute: '#d97706', link: '#0369a1', meta: '#db2777' },
  },
  css: {
    accent: '#2965f1',
    dark: { keyword: '#6ea8ff', string: '#7ee8c7', number: '#fbbf24', function: '#93c5fd', type: '#a5b4fc', tag: '#f472b6', attribute: '#7dd3fc', link: '#00f0ff', meta: '#c084fc' },
    light: { keyword: '#1d4ed8', string: '#047857', number: '#b45309', function: '#2563eb', type: '#4f46e5', tag: '#db2777', attribute: '#0369a1', link: '#0891b2', meta: '#9333ea' },
  },
  javascript: {
    accent: '#f7df1e',
    dark: { keyword: '#fde047', string: '#7ee8c7', number: '#fbbf24', function: '#fef08a', type: '#93c5fd', tag: '#f472b6', attribute: '#fde68a', link: '#00f0ff', meta: '#c084fc' },
    light: { keyword: '#a16207', string: '#047857', number: '#b45309', function: '#854d0e', type: '#2563eb', tag: '#db2777', attribute: '#b45309', link: '#0891b2', meta: '#9333ea' },
  },
  typescript: {
    accent: '#3178c6',
    dark: { keyword: '#5ea9ff', string: '#7ee8c7', number: '#fbbf24', function: '#93c5fd', type: '#7dd3fc', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#c084fc' },
    light: { keyword: '#1d4ed8', string: '#047857', number: '#b45309', function: '#2563eb', type: '#0369a1', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#9333ea' },
  },
  python: {
    accent: '#3776ab',
    dark: { keyword: '#5ea9d6', string: '#ffd43b', number: '#fbbf24', function: '#8ecae6', type: '#ffd43b', tag: '#f472b6', attribute: '#a5d8ff', link: '#00f0ff', meta: '#c084fc' },
    light: { keyword: '#1d5c99', string: '#92700c', number: '#b45309', function: '#2563eb', type: '#854d0e', tag: '#db2777', attribute: '#0369a1', link: '#0891b2', meta: '#9333ea' },
  },
  c: {
    accent: '#5c6bc0',
    dark: { keyword: '#9fa8da', string: '#7ee8c7', number: '#fbbf24', function: '#c5cae9', type: '#8ecae6', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#7986cb' },
    light: { keyword: '#3949ab', string: '#047857', number: '#b45309', function: '#283593', type: '#0369a1', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#3949ab' },
  },
  cpp: {
    accent: '#00599c',
    dark: { keyword: '#4db2ff', string: '#7ee8c7', number: '#fbbf24', function: '#90caf9', type: '#7dd3fc', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#64b5f6' },
    light: { keyword: '#01579b', string: '#047857', number: '#b45309', function: '#0277bd', type: '#0369a1', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#01579b' },
  },
  csharp: {
    accent: '#9b4f96',
    dark: { keyword: '#d8a7e8', string: '#7ee8c7', number: '#fbbf24', function: '#e9d5ff', type: '#c084fc', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#b388ff' },
    light: { keyword: '#7b1fa2', string: '#047857', number: '#b45309', function: '#6a1b9a', type: '#9333ea', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#7b1fa2' },
  },
  java: {
    accent: '#ed8b00',
    dark: { keyword: '#ffb74d', string: '#7ee8c7', number: '#fbbf24', function: '#ffcc80', type: '#ef9a9a', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#ff8a65' },
    light: { keyword: '#e65100', string: '#047857', number: '#b45309', function: '#bf360c', type: '#c62828', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#d84315' },
  },
  rust: {
    accent: '#dea584',
    dark: { keyword: '#ffb088', string: '#7ee8c7', number: '#fbbf24', function: '#ffd0b0', type: '#f4a261', tag: '#f472b6', attribute: '#e9c46a', link: '#00f0ff', meta: '#e76f51' },
    light: { keyword: '#b7410e', string: '#047857', number: '#b45309', function: '#9a3412', type: '#c2410c', tag: '#db2777', attribute: '#92700c', link: '#0891b2', meta: '#c2410c' },
  },
  json: {
    accent: '#f59e0b',
    dark: { keyword: '#fbbf24', string: '#7ee8c7', number: '#fde68a', function: '#fbbf24', type: '#93c5fd', tag: '#f472b6', attribute: '#fcd34d', link: '#00f0ff', meta: '#c084fc' },
    light: { keyword: '#b45309', string: '#047857', number: '#92400e', function: '#b45309', type: '#2563eb', tag: '#db2777', attribute: '#92400e', link: '#0891b2', meta: '#9333ea' },
  },
  xml: {
    accent: '#f16529',
    dark: { keyword: '#ff9e64', string: '#ffd479', number: '#fbbf24', function: '#ffb199', type: '#93c5fd', tag: '#ff8a5c', attribute: '#ffc46b', link: '#7dd3fc', meta: '#f472b6' },
    light: { keyword: '#c2410c', string: '#b45309', number: '#b45309', function: '#9a3412', type: '#2563eb', tag: '#dc2626', attribute: '#d97706', link: '#0369a1', meta: '#db2777' },
  },
  sql: {
    accent: '#00758f',
    dark: { keyword: '#38bdf8', string: '#7ee8c7', number: '#fbbf24', function: '#7dd3fc', type: '#a5f3fc', tag: '#f472b6', attribute: '#67e8f9', link: '#00f0ff', meta: '#c084fc' },
    light: { keyword: '#0369a1', string: '#047857', number: '#b45309', function: '#0284c7', type: '#0e7490', tag: '#db2777', attribute: '#0891b2', link: '#0891b2', meta: '#9333ea' },
  },
  php: {
    accent: '#777bb4',
    dark: { keyword: '#a5a8e8', string: '#7ee8c7', number: '#fbbf24', function: '#c7c9f5', type: '#93c5fd', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#8b8fd9' },
    light: { keyword: '#4f46e5', string: '#047857', number: '#b45309', function: '#4338ca', type: '#2563eb', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#4f46e5' },
  },
  go: {
    accent: '#00add8',
    dark: { keyword: '#38e1ff', string: '#7ee8c7', number: '#fbbf24', function: '#a5f3fc', type: '#67e8f9', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#22d3ee' },
    light: { keyword: '#0284c7', string: '#047857', number: '#b45309', function: '#0369a1', type: '#0e7490', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#0891b2' },
  },
  text: {
    accent: '#8a8a9e',
    dark: { keyword: '#c9c9d6', string: '#7ee8c7', number: '#fbbf24', function: '#e8e8f0', type: '#93c5fd', tag: '#f472b6', attribute: '#a5b4fc', link: '#00f0ff', meta: '#c084fc' },
    light: { keyword: '#374151', string: '#047857', number: '#b45309', function: '#111827', type: '#2563eb', tag: '#db2777', attribute: '#4f46e5', link: '#0891b2', meta: '#9333ea' },
  },
};

export function languageAccent(language: LanguageId): string {
  return DEFS[language].accent;
}

export function languagePalette(
  language: LanguageId,
  dark: boolean,
): LanguagePalette {
  const def = DEFS[language];
  return {
    accent: def.accent,
    ...(dark ? def.dark : def.light),
    comment: dark ? '#6b6b82' : '#94a3b8',
    heading: dark ? '#e8e8f0' : '#111827',
  };
}

import type { Extension } from '@codemirror/state';

/**
 * Registro de linguagens do editor (Fase 2).
 *
 * Os metadados (nome, extensões, tipo de documento) ficam no bundle
 * inicial porque são pequenos e necessários para detectar o arquivo
 * aberto. Já o suporte de sintaxe de cada linguagem é carregado sob
 * demanda via dynamic import: abrir um .py não baixa o suporte a Rust,
 * SQL etc. Cada loader vira um chunk separado no build.
 */

export type LanguageId =
  | 'markdown'
  | 'latex'
  | 'html'
  | 'css'
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'c'
  | 'cpp'
  | 'csharp'
  | 'java'
  | 'rust'
  | 'json'
  | 'xml'
  | 'sql'
  | 'php'
  | 'go'
  | 'text';

/** Como o painel lateral trata o arquivo. */
export type DocumentKind = 'markdown' | 'latex' | 'html' | 'code';

export interface LanguageDef {
  id: LanguageId;
  label: string;
  /** Extensões (minúsculas, sem ponto) associadas à linguagem. */
  extensions: readonly string[];
  /** Extensão padrão para documento novo / salvar como. */
  defaultExtension: string;
  kind: DocumentKind;
  /** MIME para download/exportação no navegador. */
  mimeType: string;
  /** Quebra de linha visual: documento quebra, código não. */
  lineWrapping: boolean;
  load: () => Promise<Extension>;
}

export const LANGUAGES: readonly LanguageDef[] = [
  {
    id: 'markdown',
    label: 'Markdown',
    extensions: ['md', 'markdown', 'mdx'],
    defaultExtension: 'md',
    kind: 'markdown',
    mimeType: 'text/markdown',
    lineWrapping: true,
    load: async () => (await import('@codemirror/lang-markdown')).markdown(),
  },
  {
    id: 'latex',
    label: 'LaTeX',
    extensions: ['tex', 'latex', 'sty', 'cls', 'bib'],
    defaultExtension: 'tex',
    kind: 'latex',
    mimeType: 'text/x-tex',
    lineWrapping: true,
    load: async () => {
      const [{ StreamLanguage }, { stex }] = await Promise.all([
        import('@codemirror/language'),
        import('@codemirror/legacy-modes/mode/stex'),
      ]);
      return StreamLanguage.define(stex);
    },
  },
  {
    id: 'html',
    label: 'HTML',
    extensions: ['html', 'htm'],
    defaultExtension: 'html',
    kind: 'html',
    mimeType: 'text/html',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-html')).html(),
  },
  {
    id: 'css',
    label: 'CSS',
    extensions: ['css', 'scss', 'less'],
    defaultExtension: 'css',
    kind: 'code',
    mimeType: 'text/css',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-css')).css(),
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    extensions: ['js', 'mjs', 'cjs', 'jsx'],
    defaultExtension: 'js',
    kind: 'code',
    mimeType: 'text/javascript',
    lineWrapping: false,
    load: async () =>
      (await import('@codemirror/lang-javascript')).javascript({
        jsx: true,
      }),
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    extensions: ['ts', 'mts', 'cts', 'tsx'],
    defaultExtension: 'ts',
    kind: 'code',
    mimeType: 'text/typescript',
    lineWrapping: false,
    load: async () =>
      (await import('@codemirror/lang-javascript')).javascript({
        typescript: true,
        jsx: true,
      }),
  },
  {
    id: 'python',
    label: 'Python',
    extensions: ['py', 'pyw', 'pyi'],
    defaultExtension: 'py',
    kind: 'code',
    mimeType: 'text/x-python',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-python')).python(),
  },
  {
    id: 'c',
    label: 'C',
    extensions: ['c', 'h'],
    defaultExtension: 'c',
    kind: 'code',
    mimeType: 'text/x-csrc',
    lineWrapping: false,
    // O pacote lang-cpp cobre C e C++ (mesma gramática Lezer).
    load: async () => (await import('@codemirror/lang-cpp')).cpp(),
  },
  {
    id: 'cpp',
    label: 'C++',
    extensions: ['cpp', 'cxx', 'cc', 'c++', 'hpp', 'hh', 'hxx'],
    defaultExtension: 'cpp',
    kind: 'code',
    mimeType: 'text/x-c++src',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-cpp')).cpp(),
  },
  {
    id: 'csharp',
    label: 'C#',
    extensions: ['cs', 'csx'],
    defaultExtension: 'cs',
    kind: 'code',
    mimeType: 'text/x-csharp',
    lineWrapping: false,
    load: async () => {
      const [{ StreamLanguage }, { csharp }] = await Promise.all([
        import('@codemirror/language'),
        import('@codemirror/legacy-modes/mode/clike'),
      ]);
      return StreamLanguage.define(csharp);
    },
  },
  {
    id: 'java',
    label: 'Java',
    extensions: ['java'],
    defaultExtension: 'java',
    kind: 'code',
    mimeType: 'text/x-java-source',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-java')).java(),
  },
  {
    id: 'rust',
    label: 'Rust',
    extensions: ['rs'],
    defaultExtension: 'rs',
    kind: 'code',
    mimeType: 'text/rust',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-rust')).rust(),
  },
  {
    id: 'json',
    label: 'JSON',
    extensions: ['json', 'jsonc'],
    defaultExtension: 'json',
    kind: 'code',
    mimeType: 'application/json',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-json')).json(),
  },
  {
    id: 'xml',
    label: 'XML',
    extensions: ['xml', 'svg', 'xhtml'],
    defaultExtension: 'xml',
    kind: 'code',
    mimeType: 'application/xml',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-xml')).xml(),
  },
  {
    id: 'sql',
    label: 'SQL',
    extensions: ['sql'],
    defaultExtension: 'sql',
    kind: 'code',
    mimeType: 'application/sql',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-sql')).sql(),
  },
  {
    id: 'php',
    label: 'PHP',
    extensions: ['php'],
    defaultExtension: 'php',
    kind: 'code',
    mimeType: 'application/x-httpd-php',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-php')).php(),
  },
  {
    id: 'go',
    label: 'Go',
    extensions: ['go'],
    defaultExtension: 'go',
    kind: 'code',
    mimeType: 'text/x-go',
    lineWrapping: false,
    load: async () => (await import('@codemirror/lang-go')).go(),
  },
  {
    id: 'text',
    label: 'Texto',
    extensions: ['txt', 'text', 'log'],
    defaultExtension: 'txt',
    kind: 'code',
    mimeType: 'text/plain',
    lineWrapping: true,
    load: async () => [],
  },
];

const BY_ID = new Map(LANGUAGES.map((language) => [language.id, language]));

const BY_EXTENSION = new Map<string, LanguageDef>();
for (const language of LANGUAGES) {
  for (const extension of language.extensions) {
    if (!BY_EXTENSION.has(extension)) BY_EXTENSION.set(extension, language);
  }
}

/** Todas as extensões que o ZendeX abre como documento/código. */
export const SUPPORTED_EXTENSIONS: readonly string[] = [
  ...BY_EXTENSION.keys(),
];

export function languageById(id: LanguageId): LanguageDef {
  return BY_ID.get(id) ?? BY_ID.get('text')!;
}

export function isLanguageId(value: unknown): value is LanguageId {
  return typeof value === 'string' && BY_ID.has(value as LanguageId);
}

/** Extensão (minúscula, sem ponto) de um nome/caminho, ou '' se não houver. */
export function fileExtension(nameOrPath: string): string {
  const base = nameOrPath.split(/[\\/]/).filter(Boolean).pop() ?? nameOrPath;
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
}

/**
 * Linguagem de um arquivo pelo nome. Arquivo sem extensão ou com
 * extensão desconhecida abre como texto puro (nunca é recusado por
 * aqui; quem decide aceitar/recusar é a camada de abertura).
 */
export function languageForFileName(nameOrPath: string): LanguageDef {
  return BY_EXTENSION.get(fileExtension(nameOrPath)) ?? languageById('text');
}

export function isSupportedFileName(nameOrPath: string): boolean {
  return BY_EXTENSION.has(fileExtension(nameOrPath));
}

/** Documento com preview renderizado + PDF (Markdown/LaTeX). */
export function isDocumentLanguage(id: LanguageId): boolean {
  const kind = languageById(id).kind;
  return kind === 'markdown' || kind === 'latex';
}

/** Garante que o nome tenha uma extensão coerente com a linguagem. */
export function ensureFileExtension(name: string, language: LanguageId): string {
  const def = languageById(language);
  const clean = name.trim() || `sem-titulo.${def.defaultExtension}`;
  return isSupportedFileName(clean)
    ? clean
    : `${clean}.${def.defaultExtension}`;
}

/** Nome sugerido para um documento novo da linguagem. */
export function untitledFileName(language: LanguageId): string {
  return `sem-titulo.${languageById(language).defaultExtension}`;
}

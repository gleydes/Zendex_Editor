/* Cabeçalho e rodapé personalizados do PDF gerado.
 *
 * A configuração fica salva no localStorage (chave própria, separada do
 * autosave do documento) e é aplicada só na área de impressão: na tela
 * do editor nada muda.
 */

export type HeaderFooterPosition = 'left' | 'center' | 'right';
export type HeaderFooterFontSize = 'small' | 'medium';

export interface HeaderFooterSection {
  enabled: boolean;
  left: string;
  center: string;
  right: string;
}

export interface HeaderFooterConfig {
  header: HeaderFooterSection;
  footer: HeaderFooterSection;
  /** Mostra "Página X de Y" na margem inferior (counter do CSS paged media). */
  showPageNumbers: boolean;
  pageNumberPosition: HeaderFooterPosition;
  /** Linha separadora abaixo do cabeçalho e acima do rodapé. */
  showSeparators: boolean;
  fontSize: HeaderFooterFontSize;
}

export const HEADER_FOOTER_STORAGE_KEY = 'zendex-header-footer-v1';

export const DEFAULT_HEADER_FOOTER: HeaderFooterConfig = {
  header: { enabled: false, left: '', center: '', right: '' },
  footer: { enabled: false, left: '', center: '', right: '' },
  showPageNumbers: false,
  pageNumberPosition: 'right',
  showSeparators: true,
  fontSize: 'small',
};

function sanitizeSection(value: unknown): HeaderFooterSection {
  const raw = (value ?? {}) as Partial<HeaderFooterSection>;
  return {
    enabled: raw.enabled === true,
    left: typeof raw.left === 'string' ? raw.left : '',
    center: typeof raw.center === 'string' ? raw.center : '',
    right: typeof raw.right === 'string' ? raw.right : '',
  };
}

export function loadHeaderFooter(): HeaderFooterConfig {
  try {
    const raw = localStorage.getItem(HEADER_FOOTER_STORAGE_KEY);
    if (!raw) return DEFAULT_HEADER_FOOTER;
    const parsed = JSON.parse(raw) as Partial<HeaderFooterConfig>;
    return {
      header: sanitizeSection(parsed.header),
      footer: sanitizeSection(parsed.footer),
      showPageNumbers: parsed.showPageNumbers === true,
      pageNumberPosition:
        parsed.pageNumberPosition === 'left' ||
        parsed.pageNumberPosition === 'center' ||
        parsed.pageNumberPosition === 'right'
          ? parsed.pageNumberPosition
          : 'right',
      showSeparators: parsed.showSeparators !== false,
      fontSize: parsed.fontSize === 'medium' ? 'medium' : 'small',
    };
  } catch {
    return DEFAULT_HEADER_FOOTER;
  }
}

export function saveHeaderFooter(config: HeaderFooterConfig): void {
  try {
    localStorage.setItem(HEADER_FOOTER_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // localStorage indisponível/cheio: a configuração vale só nesta sessão.
  }
}

export interface HeaderFooterVariables {
  /** Nome do documento sem extensão. */
  titulo: string;
  /** Nome do documento com extensão. */
  arquivo: string;
  /** Data atual em pt-BR (dd/mm/aaaa). */
  data: string;
  /** "Markdown" ou "LaTeX". */
  modo: string;
}

export function buildVariables(fileName: string, modeLabel: string): HeaderFooterVariables {
  return {
    titulo: fileName.replace(/\.(md|markdown|tex|txt)$/i, '').trim() || 'documento',
    arquivo: fileName,
    data: new Date().toLocaleDateString('pt-BR'),
    modo: modeLabel,
  };
}

/** Substitui {titulo}, {arquivo}, {data} e {modo} no texto do campo. */
export function substituteVariables(
  text: string,
  variables: HeaderFooterVariables,
): string {
  return text
    .split('{titulo}')
    .join(variables.titulo)
    .split('{arquivo}')
    .join(variables.arquivo)
    .split('{data}')
    .join(variables.data)
    .split('{modo}')
    .join(variables.modo);
}

export const HEADER_FOOTER_VARIABLES: Array<{ token: string; description: string }> = [
  { token: '{titulo}', description: 'nome do documento, sem extensão' },
  { token: '{arquivo}', description: 'nome do documento, com extensão' },
  { token: '{data}', description: 'data de hoje' },
  { token: '{modo}', description: 'Markdown ou LaTeX' },
];

/* --- Presets: um clique preenche os campos; o usuário edita depois.
 * Textos genéricos de propósito — nenhum dado pessoal presumido. --- */

export type HeaderFooterPreset = 'academico' | 'simples' | 'limpar';

export function applyPreset(preset: HeaderFooterPreset): HeaderFooterConfig {
  switch (preset) {
    case 'academico':
      return {
        header: {
          enabled: true,
          left: 'Instituição',
          center: '',
          right: 'Disciplina',
        },
        footer: { enabled: true, left: '{titulo}', center: '', right: '{data}' },
        showPageNumbers: true,
        pageNumberPosition: 'right',
        showSeparators: true,
        fontSize: 'small',
      };
    case 'simples':
      return {
        header: { enabled: true, left: '{titulo}', center: '', right: '' },
        footer: { enabled: false, left: '', center: '', right: '' },
        showPageNumbers: true,
        pageNumberPosition: 'right',
        showSeparators: true,
        fontSize: 'small',
      };
    case 'limpar':
      return {
        header: { enabled: false, left: '', center: '', right: '' },
        footer: { enabled: false, left: '', center: '', right: '' },
        showPageNumbers: false,
        pageNumberPosition: 'right',
        showSeparators: true,
        fontSize: 'small',
      };
  }
}

/** A seção tem algo para mostrar? (ativada e com algum campo preenchido) */
export function sectionHasContent(section: HeaderFooterSection): boolean {
  return (
    section.enabled &&
    (section.left.trim() !== '' ||
      section.center.trim() !== '' ||
      section.right.trim() !== '')
  );
}

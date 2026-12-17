import {
  isLanguageId,
  languageById,
  untitledFileName,
  type LanguageId,
} from './languages';

/**
 * Estado do documento e migração do autosave.
 *
 * Até a v0.4 o autosave guardava dois buffers (Markdown e LaTeX) e um
 * nome de arquivo compartilhado. Na Fase 2 o editor virou
 * multi-linguagem, então o estado passou a ter três "slots" — Markdown,
 * LaTeX e código (HTML/CSS/Python/C#/...) — cada um com conteúdo, nome
 * e indicador de alterações próprios. Trocar de linguagem não perde o
 * que estava aberto no outro slot, e salvar nunca grava o conteúdo de
 * um slot no arquivo de outro.
 *
 * A migração lê o formato antigo (v1) sem perder nada: os dois buffers
 * viram os slots Markdown/LaTeX e o nome salvo vai para o slot que
 * estava ativo.
 */

export type SlotId = 'markdown' | 'latex' | 'code';

export interface DocumentSlot {
  content: string;
  fileName: string;
  /** Linguagem do slot (nos slots de documento é fixa). */
  language: LanguageId;
  isDirty: boolean;
}

export interface DocumentState {
  activeSlot: SlotId;
  slots: Record<SlotId, DocumentSlot>;
}

export type ViewMode = 'split' | 'editor' | 'preview';

export interface PersistedAppState {
  version: 2;
  document: DocumentState;
  viewMode: ViewMode;
  darkMode: boolean;
  syncScroll: boolean;
}

export function slotForLanguage(language: LanguageId): SlotId {
  const kind = languageById(language).kind;
  if (kind === 'markdown') return 'markdown';
  if (kind === 'latex') return 'latex';
  return 'code';
}

export function defaultDocumentState(
  markdownContent: string,
  latexContent: string,
): DocumentState {
  return {
    activeSlot: 'markdown',
    slots: {
      markdown: {
        content: markdownContent,
        fileName: untitledFileName('markdown'),
        language: 'markdown',
        isDirty: false,
      },
      latex: {
        content: latexContent,
        fileName: untitledFileName('latex'),
        language: 'latex',
        isDirty: false,
      },
      code: {
        content: '',
        fileName: untitledFileName('text'),
        language: 'text',
        isDirty: false,
      },
    },
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function sanitizeSlot(
  value: unknown,
  fallback: DocumentSlot,
  fixedLanguage?: LanguageId,
): DocumentSlot {
  const record = asRecord(value);
  if (!record) return fallback;
  const language = fixedLanguage
    ? fixedLanguage
    : isLanguageId(record.language) &&
        slotForLanguage(record.language) === 'code'
      ? record.language
      : fallback.language;
  return {
    content: asString(record.content) ?? fallback.content,
    fileName: asString(record.fileName)?.trim() || fallback.fileName,
    language,
    isDirty: record.isDirty === true,
  };
}

function sanitizeViewMode(value: unknown): ViewMode {
  return value === 'editor' || value === 'preview' ? value : 'split';
}

/**
 * Lê o autosave (v2 atual ou v1 legado) e devolve o estado completo.
 * Qualquer campo ausente/corrompido cai no padrão sem derrubar o app.
 */
export function migratePersistedState(
  raw: unknown,
  defaults: { markdownContent: string; latexContent: string },
): PersistedAppState {
  const fallbackDocument = defaultDocumentState(
    defaults.markdownContent,
    defaults.latexContent,
  );
  const fallback: PersistedAppState = {
    version: 2,
    document: fallbackDocument,
    viewMode: 'split',
    darkMode: true,
    syncScroll: true,
  };

  const record = asRecord(raw);
  if (!record) return fallback;

  const viewMode = sanitizeViewMode(record.viewMode);
  const darkMode = record.darkMode !== false;
  const syncScroll = record.syncScroll !== false;

  if (record.version === 2) {
    const documentRecord = asRecord(record.document);
    const slotsRecord = asRecord(documentRecord?.slots);
    const activeSlot =
      documentRecord?.activeSlot === 'latex' ||
      documentRecord?.activeSlot === 'code'
        ? documentRecord.activeSlot
        : 'markdown';
    return {
      version: 2,
      document: {
        activeSlot,
        slots: {
          markdown: sanitizeSlot(
            slotsRecord?.markdown,
            fallbackDocument.slots.markdown,
            'markdown',
          ),
          latex: sanitizeSlot(
            slotsRecord?.latex,
            fallbackDocument.slots.latex,
            'latex',
          ),
          code: sanitizeSlot(slotsRecord?.code, fallbackDocument.slots.code),
        },
      },
      viewMode,
      darkMode,
      syncScroll,
    };
  }

  // Formato v1 (até a v0.4): mdContent/latexContent/fileName/editorMode.
  const editorMode = record.editorMode === 'latex' ? 'latex' : 'markdown';
  const fileName = asString(record.fileName)?.trim();
  const isDirty = record.isDirty === true;
  const document = defaultDocumentState(
    asString(record.mdContent) ?? defaults.markdownContent,
    asString(record.latexContent) ?? defaults.latexContent,
  );
  document.activeSlot = editorMode;
  if (fileName) document.slots[editorMode].fileName = fileName;
  document.slots[editorMode].isDirty = isDirty;

  return { version: 2, document, viewMode, darkMode, syncScroll };
}

export function parsePersistedState(
  rawText: string | null,
  defaults: { markdownContent: string; latexContent: string },
): PersistedAppState {
  if (!rawText) return migratePersistedState(null, defaults);
  try {
    return migratePersistedState(JSON.parse(rawText), defaults);
  } catch {
    return migratePersistedState(null, defaults);
  }
}

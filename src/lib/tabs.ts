import {
  isLanguageId,
  languageForFileName,
  untitledFileName,
  type LanguageId,
} from './languages';
import type { DocumentState } from './documentState';

/**
 * Modelo de abas (Fase 3): vários documentos abertos, cada um com
 * conteúdo, nome, linguagem, alterações e destino de salvamento
 * próprios. Substitui os três slots da Fase 2 — a migração converte
 * cada slot em uma aba, sem perder nada.
 *
 * As operações são puras (estado → estado) para serem testáveis sem
 * interface; a persistência fica em lib/tabStore.ts (IndexedDB).
 */

export interface DocumentTab {
  id: string;
  content: string;
  fileName: string;
  language: LanguageId;
  isDirty: boolean;
  /** Caminho no desktop (Tauri); null na web ou documento novo. */
  desktopPath: string | null;
}

export interface TabsState {
  tabs: DocumentTab[];
  activeTabId: string;
}

let tabCounter = 0;

export function newTabId(): string {
  tabCounter += 1;
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${tabCounter}`;
  return `tab-${random}`;
}

export function createTab(
  partial: Partial<DocumentTab> & { language: LanguageId },
): DocumentTab {
  return {
    id: partial.id ?? newTabId(),
    content: partial.content ?? '',
    fileName: partial.fileName ?? untitledFileName(partial.language),
    language: partial.language,
    isDirty: partial.isDirty ?? false,
    desktopPath: partial.desktopPath ?? null,
  };
}

export function activeTab(state: TabsState): DocumentTab {
  return state.tabs.find((tab) => tab.id === state.activeTabId) ?? state.tabs[0];
}

export function addTab(state: TabsState, tab: DocumentTab): TabsState {
  return { tabs: [...state.tabs, tab], activeTabId: tab.id };
}

export function activateTab(state: TabsState, tabId: string): TabsState {
  return state.tabs.some((tab) => tab.id === tabId)
    ? { ...state, activeTabId: tabId }
    : state;
}

/**
 * Fecha uma aba. A ativa passa a ser a vizinha (direita, ou esquerda
 * se era a última). Fechar a única aba cria um Markdown em branco —
 * o editor nunca fica sem documento.
 */
export function closeTab(
  state: TabsState,
  tabId: string,
  blankContent = '',
): TabsState {
  const index = state.tabs.findIndex((tab) => tab.id === tabId);
  if (index === -1) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== tabId);
  if (tabs.length === 0) {
    const blank = createTab({ language: 'markdown', content: blankContent });
    return { tabs: [blank], activeTabId: blank.id };
  }
  const activeTabId =
    state.activeTabId === tabId
      ? tabs[Math.min(index, tabs.length - 1)].id
      : state.activeTabId;
  return { tabs, activeTabId };
}

export function updateTab(
  state: TabsState,
  tabId: string,
  patch: Partial<DocumentTab>,
): TabsState {
  return {
    ...state,
    tabs: state.tabs.map((tab) =>
      tab.id === tabId ? { ...tab, ...patch, id: tab.id } : tab,
    ),
  };
}

export function moveTab(
  state: TabsState,
  tabId: string,
  targetIndex: number,
): TabsState {
  const from = state.tabs.findIndex((tab) => tab.id === tabId);
  if (from === -1) return state;
  const tabs = [...state.tabs];
  const [moved] = tabs.splice(from, 1);
  const to = Math.min(Math.max(targetIndex, 0), tabs.length);
  tabs.splice(to, 0, moved);
  return { ...state, tabs };
}

/** Próxima/anterior aba (Ctrl+Tab / Ctrl+Shift+Tab), com volta circular. */
export function cycleTab(state: TabsState, direction: 1 | -1): TabsState {
  if (state.tabs.length < 2) return state;
  const index = state.tabs.findIndex((tab) => tab.id === state.activeTabId);
  const next =
    (index + direction + state.tabs.length) % state.tabs.length;
  return { ...state, activeTabId: state.tabs[next].id };
}

/** Aba já aberta para um caminho desktop (focar em vez de duplicar). */
export function findTabByPath(
  state: TabsState,
  desktopPath: string,
): DocumentTab | undefined {
  return state.tabs.find((tab) => tab.desktopPath === desktopPath);
}

/** Converte os três slots da Fase 2 em abas, na ordem MD/LaTeX/código. */
export function tabsFromSlots(document: DocumentState): TabsState {
  const order = ['markdown', 'latex', 'code'] as const;
  const tabs = order.map((slotId) => {
    const slot = document.slots[slotId];
    return createTab({
      content: slot.content,
      fileName: slot.fileName,
      language: slot.language,
      isDirty: slot.isDirty,
    });
  });
  const activeIndex = order.indexOf(document.activeSlot);
  return { tabs, activeTabId: tabs[activeIndex].id };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function sanitizeTab(value: unknown): DocumentTab | null {
  const record = asRecord(value);
  if (!record || typeof record.content !== 'string') return null;
  const fileName =
    typeof record.fileName === 'string' && record.fileName.trim()
      ? record.fileName
      : 'sem-titulo.txt';
  const language = isLanguageId(record.language)
    ? record.language
    : languageForFileName(fileName).id;
  return {
    id: typeof record.id === 'string' && record.id ? record.id : newTabId(),
    content: record.content,
    fileName,
    language,
    isDirty: record.isDirty === true,
    desktopPath:
      typeof record.desktopPath === 'string' ? record.desktopPath : null,
  };
}

/** Lê o estado de abas persistido; qualquer corrupção cai no padrão. */
export function sanitizeTabsState(
  value: unknown,
  fallback: TabsState,
): TabsState {
  const record = asRecord(value);
  if (!record || !Array.isArray(record.tabs)) return fallback;
  const tabs = record.tabs
    .map(sanitizeTab)
    .filter((tab): tab is DocumentTab => tab !== null);
  if (tabs.length === 0) return fallback;
  // IDs duplicados quebrariam a chave do editor: deduplicar.
  const seen = new Set<string>();
  for (const tab of tabs) {
    if (seen.has(tab.id)) tab.id = newTabId();
    seen.add(tab.id);
  }
  const activeTabId = tabs.some((tab) => tab.id === record.activeTabId)
    ? (record.activeTabId as string)
    : tabs[0].id;
  return { tabs, activeTabId };
}

import {
  lazy,
  Suspense,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ChangeEvent,
} from 'react';
import {
  Columns,
  Eye,
  Edit3,
  FileText,
  Sigma,
  Code2,
  X,
} from 'lucide-react';
import { Preview } from './components/Preview';
import { Toolbar } from './components/Toolbar';
import { StatusBar } from './components/StatusBar';
import { LatexPreview } from './components/LatexPreview';
import { LatexToolbar } from './components/LatexToolbar';
import { HtmlPreview } from './components/HtmlPreview';
import { TabBar } from './components/TabBar';
import { OutlinePanel } from './components/OutlinePanel';
import type { CursorPosition } from './components/CodeEditor';
import { MenuBar, type MenuDef } from './components/MenuBar';
import {
  DocumentContent,
  loadHighlighter,
  loadKatex,
} from './components/DocumentContent';
import {
  buildVariables,
  loadHeaderFooter,
  saveHeaderFooter,
  sectionHasContent,
  substituteVariables,
  type HeaderFooterConfig,
  type HeaderFooterSection,
} from './lib/headerFooter';
import {
  isTauri,
  onOpenFileRequest,
  openNativeDocument,
  readNativeDocument,
  saveNativeDocumentAs,
  setNativeWindowTitle,
  takePendingFile,
  writeNativeDocument,
  type NativeDocument,
} from './lib/desktop';
import {
  LANGUAGES,
  SUPPORTED_EXTENSIONS,
  ensureFileExtension,
  isDocumentLanguage,
  languageById,
  languageForFileName,
  type LanguageId,
} from './lib/languages';
import { languageAccent } from './lib/languageColors';
import {
  parsePersistedState,
  type ViewMode,
} from './lib/documentState';
import {
  activeTab,
  addTab,
  closeTab,
  createTab,
  cycleTab,
  findTabByPath,
  moveTab,
  tabsFromSlots,
  updateTab,
  type DocumentTab,
  type TabsState,
} from './lib/tabs';
import { createTabStore } from './lib/tabStore';
import {
  DEFAULT_FONT_SIZE,
  fontSizeFromWheel,
  sanitizeFontSize,
  stepFontSize,
} from './lib/zoom';
import { documentOutline, type OutlineItem } from './lib/outline';
import type { DocumentTemplate } from './lib/templates';
import {
  imageSizeError,
  imageSnippet,
  isEmbeddableImage,
  readFileAsDataUri,
} from './lib/images';
import { hasMath } from './lib/renderDocument';
import type { EditorHandle } from './lib/editorCommands';
import { DEFAULT_CONTENT } from './hooks/useMarkdown';
import { DEFAULT_LATEX } from './hooks/useLatex';

// CodeMirror fora do chunk inicial: o núcleo do editor só baixa
// quando a interface monta, e cada linguagem é um chunk próprio.
const Editor = lazy(() =>
  import('./components/Editor').then((module) => ({
    default: module.Editor,
  })),
);
const LatexEditor = lazy(() =>
  import('./components/LatexEditor').then((module) => ({
    default: module.LatexEditor,
  })),
);
const CodeEditor = lazy(() =>
  import('./components/CodeEditor').then((module) => ({
    default: module.CodeEditor,
  })),
);

// Modal de cabeçalho/rodapé sob demanda: fora do bundle inicial.
const HeaderFooterModal = lazy(() =>
  import('./components/HeaderFooterModal').then((module) => ({
    default: module.HeaderFooterModal,
  })),
);

type ModalKind = 'shortcuts' | 'about' | 'headerFooter' | 'templates' | null;

const STORAGE_KEY = 'zendex-editor-state-v1';

interface AppSettings {
  viewMode: ViewMode;
  darkMode: boolean;
  syncScroll: boolean;
  editorFontSize: number;
  previewFontSize: number;
  showOutline: boolean;
}

interface LoadedState {
  settings: AppSettings;
  /** Abas migradas do autosave antigo (slots v1/v2). */
  initialTabs: TabsState;
}

/**
 * Lê o localStorage: preferências (v3) e, se houver, o documento no
 * formato antigo de slots para migrar para abas. As abas em si vivem
 * no IndexedDB (lib/tabStore) e substituem as migradas ao carregar,
 * se já existirem.
 */
function loadPersisted(): LoadedState {
  const defaults = {
    markdownContent: DEFAULT_CONTENT,
    latexContent: DEFAULT_LATEX,
  };
  let raw: string | null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    raw = null;
  }
  const legacy = parsePersistedState(raw, defaults);
  let extra: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === 'object') {
      extra = parsed as Record<string, unknown>;
    }
  } catch {
    extra = {};
  }
  return {
    settings: {
      viewMode: legacy.viewMode,
      darkMode: legacy.darkMode,
      syncScroll: legacy.syncScroll,
      editorFontSize: sanitizeFontSize(extra.editorFontSize),
      previewFontSize: sanitizeFontSize(extra.previewFontSize),
      showOutline: extra.showOutline === true,
    },
    initialTabs: tabsFromSlots(legacy.document),
  };
}

const persisted = loadPersisted();
const tabStore = createTabStore();

/* --- File System Access API (tipos mínimos; nem todo navegador suporta) --- */
interface FileHandleLike {
  name: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>;
    close: () => Promise<void>;
  }>;
}

interface PickerWindow {
  showOpenFilePicker?: (options?: unknown) => Promise<FileHandleLike[]>;
  showSaveFilePicker?: (options?: unknown) => Promise<FileHandleLike>;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function downloadBlob(name: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadFile(name: string, content: string, language: LanguageId) {
  downloadBlob(name, content, languageById(language).mimeType);
}

function App() {
  const [tabsState, setTabsState] = useState<TabsState>(persisted.initialTabs);
  const [viewMode, setViewMode] = useState<ViewMode>(persisted.settings.viewMode);
  const [darkMode, setDarkMode] = useState<boolean>(persisted.settings.darkMode);
  const [syncScroll, setSyncScroll] = useState<boolean>(
    persisted.settings.syncScroll,
  );
  const [editorFontSize, setEditorFontSize] = useState<number>(
    persisted.settings.editorFontSize,
  );
  const [previewFontSize, setPreviewFontSize] = useState<number>(
    persisted.settings.previewFontSize,
  );
  const [showOutline, setShowOutline] = useState<boolean>(
    persisted.settings.showOutline,
  );
  const [modal, setModal] = useState<ModalKind>(null);
  // Modelos sob demanda: o conteúdo deles não pesa no bundle inicial.
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  useEffect(() => {
    if (modal !== 'templates' || templates.length > 0) return;
    let cancelled = false;
    void import('./lib/templates').then((module) => {
      if (!cancelled) setTemplates([...module.TEMPLATES]);
    });
    return () => {
      cancelled = true;
    };
  }, [modal, templates.length]);
  const [headerFooter, setHeaderFooter] =
    useState<HeaderFooterConfig>(loadHeaderFooter);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [cursor, setCursor] = useState<CursorPosition>({ line: 1, column: 1 });

  const fileHandlesRef = useRef(new Map<string, FileHandleLike>());
  const pendingFileTakenRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorHandleRef = useRef<EditorHandle | null>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const scrollSyncSourceRef = useRef<'editor' | 'preview' | null>(null);
  const scrollSyncTimerRef = useRef<number | undefined>(undefined);
  // Só persiste abas depois da leitura inicial do IndexedDB, para o
  // estado migrado não sobrescrever abas já salvas na Fase 3.
  const tabsLoadedRef = useRef(false);

  const tab = activeTab(tabsState);
  const language = tab.language;
  const languageDef = languageById(language);
  const currentContent = tab.content;
  const fileName = tab.fileName;
  const isDirty = tab.isDirty;
  const isDocument = isDocumentLanguage(language);
  const hasPreview = languageDef.kind !== 'code';
  const effectiveViewMode: ViewMode = hasPreview ? viewMode : 'editor';

  const patchTab = useCallback((tabId: string, patch: Partial<DocumentTab>) => {
    setTabsState((previous) => updateTab(previous, tabId, patch));
  }, []);

  const setCurrentContent = useCallback(
    (content: string) => {
      setTabsState((previous) => {
        const current = activeTab(previous);
        if (current.content === content) return previous;
        return updateTab(previous, current.id, { content, isDirty: true });
      });
    },
    [],
  );

  /* Tema escuro */
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  /* Abas: carrega do IndexedDB (ou migra os slots antigos) */
  useEffect(() => {
    let cancelled = false;
    void tabStore
      .load(persisted.initialTabs)
      .then((stored) => {
        if (cancelled) return;
        if (stored) setTabsState(stored);
        tabsLoadedRef.current = true;
      })
      .catch(() => {
        tabsLoadedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
    // Só na montagem.
  }, []);

  /* Autosave das abas no IndexedDB (debounce) */
  useEffect(() => {
    if (!tabsLoadedRef.current) return;
    const timer = window.setTimeout(() => {
      void tabStore.save(tabsState);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [tabsState]);

  /* Preferências no localStorage */
  const settingsRef = useRef<AppSettings>(persisted.settings);
  useEffect(() => {
    const settings: AppSettings = {
      viewMode,
      darkMode,
      syncScroll,
      editorFontSize,
      previewFontSize,
      showOutline,
    };
    settingsRef.current = settings;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ version: 3, ...settings }),
        );
      } catch {
        // localStorage indisponível/cheio: o editor continua funcionando.
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [viewMode, darkMode, syncScroll, editorFontSize, previewFontSize, showOutline]);

  useEffect(() => {
    const flush = () => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ version: 3, ...settingsRef.current }),
        );
      } catch {
        // Sem autosave ao fechar: nada a fazer.
      }
      if (tabsLoadedRef.current) void tabStore.save(tabsState);
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, [tabsState]);

  /* Preview com leve debounce só em documento grande. */
  const [debouncedPreview, setDebouncedPreview] = useState({
    tabId: tab.id,
    content: currentContent,
  });
  useEffect(() => {
    if (currentContent.length < 30000) return;
    const timer = window.setTimeout(
      () => setDebouncedPreview({ tabId: tab.id, content: currentContent }),
      150,
    );
    return () => window.clearTimeout(timer);
  }, [currentContent, tab.id]);
  const previewContent =
    currentContent.length < 30000 || debouncedPreview.tabId !== tab.id
      ? currentContent
      : debouncedPreview.content;

  const updateHeaderFooter = useCallback((config: HeaderFooterConfig) => {
    setHeaderFooter(config);
    saveHeaderFooter(config);
  }, []);

  /* PWA: botão de instalar só aparece quando o navegador oferece */
  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setInstallPrompt(null);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const handleInstall = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    setInstallPrompt(null);
  }, [installPrompt]);

  /* --- Abas ------------------------------------------------------- */

  const activateTabById = useCallback((tabId: string) => {
    setTabsState((previous) =>
      previous.activeTabId === tabId
        ? previous
        : { ...previous, activeTabId: tabId },
    );
    setCursor({ line: 1, column: 1 });
  }, []);

  const openNewTab = useCallback(
    (newTab: DocumentTab) => {
      setTabsState((previous) => addTab(previous, newTab));
      setCursor({ line: 1, column: 1 });
      if (languageById(newTab.language).kind !== 'code') setViewMode('split');
    },
    [],
  );

  const handleNew = useCallback(
    (targetLanguage: LanguageId = language) => {
      openNewTab(createTab({ language: targetLanguage }));
    },
    [language, openNewTab],
  );

  const handleTemplate = useCallback(
    (template: DocumentTemplate) => {
      setModal(null);
      openNewTab(
        createTab({
          language: template.language,
          fileName: template.fileName,
          content: template.content,
          isDirty: true,
        }),
      );
    },
    [openNewTab],
  );

  const handleCloseTab = useCallback(
    (tabId: string) => {
      const target = tabsState.tabs.find((item) => item.id === tabId);
      if (!target) return;
      if (
        target.isDirty &&
        !window.confirm(
          `Há alterações não salvas em "${target.fileName}". Fechar a aba mesmo assim?`,
        )
      ) {
        return;
      }
      fileHandlesRef.current.delete(tabId);
      setTabsState((previous) => closeTab(previous, tabId));
      setCursor({ line: 1, column: 1 });
    },
    [tabsState],
  );

  /**
   * Trocar a linguagem recolore o editor na hora (Fase 3). Nos botões
   * Markdown/LaTeX/Código do cabeçalho, a intenção é ir para um
   * documento daquele tipo: foca a primeira aba do tipo ou cria uma.
   */
  const selectLanguage = useCallback(
    (next: LanguageId) => {
      patchTab(tab.id, { language: next });
    },
    [patchTab, tab.id],
  );

  const goToKind = useCallback(
    (kind: 'markdown' | 'latex' | 'code') => {
      const existing = tabsState.tabs.find((item) =>
        kind === 'code'
          ? languageById(item.language).kind === 'code' ||
            languageById(item.language).kind === 'html'
          : item.language === kind,
      );
      if (existing) activateTabById(existing.id);
      else handleNew(kind === 'code' ? 'text' : kind);
    },
    [activateTabById, handleNew, tabsState],
  );

  /** Abre texto numa aba nova (ou foca, se o caminho desktop já está aberto). */
  const loadText = useCallback(
    (
      name: string,
      content: string,
      handle: FileHandleLike | null,
      desktopPath: string | null,
    ) => {
      if (desktopPath) {
        const existing = findTabByPath(tabsState, desktopPath);
        if (existing) {
          activateTabById(existing.id);
          return;
        }
      }
      const detected = languageForFileName(name).id;
      const newTab = createTab({
        content,
        fileName: name,
        language: detected,
        isDirty: false,
        desktopPath,
      });
      if (handle) fileHandlesRef.current.set(newTab.id, handle);
      openNewTab(newTab);
    },
    [activateTabById, openNewTab, tabsState],
  );

  const loadFile = useCallback(
    async (file: File, handle: FileHandleLike | null) => {
      loadText(file.name, await file.text(), handle, null);
    },
    [loadText],
  );

  const loadNativeDocument = useCallback(
    (doc: NativeDocument) => {
      loadText(doc.name, doc.content, null, doc.path);
    },
    [loadText],
  );

  const handleOpen = useCallback(async () => {
    if (isTauri()) {
      try {
        const doc = await openNativeDocument();
        if (doc) loadNativeDocument(doc);
        return;
      } catch {
        window.alert('Não foi possível abrir o arquivo selecionado.');
        return;
      }
    }
    const picker = (window as unknown as PickerWindow).showOpenFilePicker;
    if (picker) {
      try {
        const handles = await picker({
          types: [
            {
              description: 'Documentos e código',
              accept: {
                'text/plain': SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`),
              },
            },
          ],
          multiple: true,
        });
        for (const handle of handles) {
          await loadFile(await handle.getFile(), handle);
        }
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        // Qualquer outra falha: cai para o input file clássico.
      }
    }
    fileInputRef.current?.click();
  }, [loadFile, loadNativeDocument]);

  const onFileInputChange = useCallback(
    async (e: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      e.target.value = '';
      for (const file of files) await loadFile(file, null);
    },
    [loadFile],
  );

  /* Colar/arrastar arquivos no editor: imagem embute, texto abre em aba. */
  const handleEditorFiles = useCallback(
    async (files: File[]) => {
      for (const file of files) {
        if (isEmbeddableImage(file)) {
          const snippetLanguage = language;
          const error = imageSizeError(file);
          if (error) {
            window.alert(error);
            continue;
          }
          const dataUri = await readFileAsDataUri(file).catch(() => null);
          const snippet = dataUri
            ? imageSnippet(snippetLanguage, file.name, dataUri)
            : null;
          if (snippet) {
            editorHandleRef.current?.insertPlainText(snippet);
          } else {
            window.alert(
              'Imagem embutida só entra em documento Markdown ou HTML.',
            );
          }
        } else if (
          SUPPORTED_EXTENSIONS.includes(
            file.name.split('.').pop()?.toLowerCase() ?? '',
          )
        ) {
          await loadFile(file, null);
        }
      }
    },
    [language, loadFile],
  );

  /* --- Salvar / exportar ------------------------------------------ */

  const writeToHandle = useCallback(
    async (handle: FileHandleLike, content: string) => {
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
    },
    [],
  );

  const handleSave = useCallback(async () => {
    const suggested = ensureFileExtension(fileName, language);
    if (isTauri()) {
      if (tab.desktopPath) {
        try {
          await writeNativeDocument(tab.desktopPath, currentContent);
          patchTab(tab.id, { isDirty: false });
          return;
        } catch {
          // Arquivo movido/sem permissão: pede um novo destino abaixo.
        }
      }
      try {
        const saved = await saveNativeDocumentAs(
          suggested,
          language,
          currentContent,
        );
        if (saved) {
          patchTab(tab.id, {
            fileName: saved.name,
            desktopPath: saved.path,
            isDirty: false,
          });
        }
      } catch {
        window.alert('Não foi possível salvar o arquivo.');
      }
      return;
    }
    const handle = fileHandlesRef.current.get(tab.id);
    if (handle) {
      try {
        await writeToHandle(handle, currentContent);
        patchTab(tab.id, { isDirty: false });
        return;
      } catch {
        // Sem permissão/arquivo sumiu: baixa como alternativa.
      }
    }
    downloadFile(suggested, currentContent, language);
    patchTab(tab.id, { fileName: suggested, isDirty: false });
  }, [currentContent, fileName, language, patchTab, tab, writeToHandle]);

  const handleSaveAs = useCallback(async () => {
    const suggested = ensureFileExtension(fileName, language);
    if (isTauri()) {
      try {
        const saved = await saveNativeDocumentAs(
          suggested,
          language,
          currentContent,
        );
        if (saved) {
          fileHandlesRef.current.delete(tab.id);
          patchTab(tab.id, {
            fileName: saved.name,
            desktopPath: saved.path,
            isDirty: false,
            language: languageForFileName(saved.name).id,
          });
        }
      } catch {
        window.alert('Não foi possível salvar o arquivo.');
      }
      return;
    }
    const picker = (window as unknown as PickerWindow).showSaveFilePicker;
    if (picker) {
      try {
        const handle = await picker({
          suggestedName: suggested,
          types: [
            {
              description: languageDef.label,
              accept: {
                [languageDef.mimeType]: languageDef.extensions.map(
                  (ext) => `.${ext}`,
                ),
              },
            },
          ],
        });
        await writeToHandle(handle, currentContent);
        fileHandlesRef.current.set(tab.id, handle);
        patchTab(tab.id, {
          fileName: handle.name,
          desktopPath: null,
          isDirty: false,
          language: languageForFileName(handle.name).id,
        });
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    const name = window.prompt('Salvar como:', suggested);
    if (!name) return;
    const finalName = ensureFileExtension(name, language);
    downloadFile(finalName, currentContent, language);
    fileHandlesRef.current.delete(tab.id);
    patchTab(tab.id, {
      fileName: finalName,
      desktopPath: null,
      isDirty: false,
    });
  }, [
    currentContent,
    fileName,
    language,
    languageDef,
    patchTab,
    tab.id,
    writeToHandle,
  ]);

  const handleExport = useCallback(async () => {
    const suggested = ensureFileExtension(fileName, language);
    if (isTauri()) {
      try {
        await saveNativeDocumentAs(suggested, language, currentContent);
      } catch {
        window.alert('Não foi possível exportar o arquivo.');
      }
      return;
    }
    downloadFile(suggested, currentContent, language);
  }, [currentContent, fileName, language]);

  const handleExportHtml = useCallback(async () => {
    const needsKatex =
      isDocument && hasMath(language === 'latex' ? 'latex' : 'markdown', currentContent);
    const [katex, highlighter, katexCss] = await Promise.all([
      needsKatex ? loadKatex().catch(() => null) : Promise.resolve(null),
      loadHighlighter().catch(() => null),
      needsKatex
        ? import('katex/dist/katex.min.css?raw')
            .then((module) => module.default.replace(/@font-face[^}]*}/g, ''))
            .catch(() => undefined)
        : Promise.resolve(undefined),
    ]);
    const { buildExportHtml, exportHtmlFileName } = await import(
      './lib/exportHtml'
    );
    const html = buildExportHtml({
      fileName,
      language,
      content: currentContent,
      katex,
      highlighter,
      katexCss,
    });
    const suggested = exportHtmlFileName(fileName);
    if (isTauri()) {
      try {
        await saveNativeDocumentAs(suggested, 'html', html);
      } catch {
        window.alert('Não foi possível exportar o HTML.');
      }
      return;
    }
    downloadBlob(suggested, html, 'text/html');
  }, [currentContent, fileName, isDocument, language]);

  const handleExportPdf = useCallback(() => {
    if (!isDocument) return;
    const previousTitle = document.title;
    const baseName = fileName.replace(/\.[^.]+$/, '').trim();
    document.title = baseName || 'documento';
    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
  }, [fileName, isDocument]);

  /* --- Zoom (Ctrl+roda, Ctrl++/Ctrl+-/Ctrl+0) ---------------------- */
  const zoomEditorByWheel = useCallback((deltaY: number, deltaMode: number) => {
    setEditorFontSize((size) => fontSizeFromWheel(size, deltaY, deltaMode));
  }, []);
  const zoomPreviewByWheel = useCallback((deltaY: number, deltaMode: number) => {
    setPreviewFontSize((size) => fontSizeFromWheel(size, deltaY, deltaMode));
  }, []);

  /* --- Sumário ------------------------------------------------------ */
  const outlineItems = useMemo(
    () => (isDocument ? documentOutline(language, currentContent) : []),
    [currentContent, isDocument, language],
  );
  const goToOutlineItem = useCallback(
    async (item: OutlineItem) => {
      if (effectiveViewMode === 'preview') setViewMode('split');
      // Espera o editor montar se estava só no preview.
      await new Promise((resolve) => setTimeout(resolve, 60));
      editorHandleRef.current?.goToLine(item.line);
      const totalLines = Math.max(1, currentContent.split('\n').length);
      const preview = previewScrollRef.current;
      if (preview) {
        const max = preview.scrollHeight - preview.clientHeight;
        if (max > 0) preview.scrollTop = ((item.line - 1) / totalLines) * max;
      }
    },
    [currentContent, effectiveViewMode],
  );

  /* --- Menu Editar / busca: sobre o CodeMirror, via handle --- */
  const ensureEditorVisible = useCallback(async (): Promise<EditorHandle | null> => {
    if (effectiveViewMode === 'preview') {
      setViewMode('split');
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    return editorHandleRef.current;
  }, [effectiveViewMode]);

  const editAction = useCallback(
    async (
      action: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll',
    ) => {
      const editor = await ensureEditorVisible();
      if (!editor) return;
      if (action === 'undo') editor.undo();
      else if (action === 'redo') editor.redo();
      else if (action === 'selectAll') editor.selectAll();
      else if (action === 'paste') {
        try {
          const text = await navigator.clipboard.readText();
          editor.replaceSelection(text);
        } catch {
          window.alert(
            'O navegador não permitiu colar pelo menu. Use Ctrl+V no editor.',
          );
        }
      } else {
        const selected = editor.selectedText();
        if (!selected) return;
        try {
          await navigator.clipboard.writeText(selected);
          if (action === 'cut') editor.replaceSelection('');
          else editor.focus();
        } catch {
          window.alert(
            'O navegador não permitiu acessar a área de transferência pelo menu.',
          );
        }
      }
    },
    [ensureEditorVisible],
  );

  const handleFind = useCallback(async () => {
    const editor = await ensureEditorVisible();
    editor?.openSearch();
  }, [ensureEditorVisible]);

  /* Rolagem sincronizada editor ↔ preview (Markdown/LaTeX, dividido). */
  const markScrollSource = useCallback((source: 'editor' | 'preview') => {
    scrollSyncSourceRef.current = source;
    window.clearTimeout(scrollSyncTimerRef.current);
    scrollSyncTimerRef.current = window.setTimeout(() => {
      scrollSyncSourceRef.current = null;
    }, 90);
  }, []);

  const onEditorScrollRatio = useCallback(
    (ratio: number) => {
      if (!syncScroll || effectiveViewMode !== 'split' || !isDocument) return;
      if (scrollSyncSourceRef.current === 'preview') return;
      const preview = previewScrollRef.current;
      if (!preview) return;
      markScrollSource('editor');
      const max = preview.scrollHeight - preview.clientHeight;
      if (max > 0) preview.scrollTop = ratio * max;
    },
    [effectiveViewMode, isDocument, markScrollSource, syncScroll],
  );

  const onPreviewScrollRatio = useCallback(
    (ratio: number) => {
      if (!syncScroll || effectiveViewMode !== 'split' || !isDocument) return;
      if (scrollSyncSourceRef.current === 'editor') return;
      markScrollSource('preview');
      editorHandleRef.current?.scrollToRatio(ratio);
    },
    [effectiveViewMode, isDocument, markScrollSource, syncScroll],
  );

  /* Desktop (Tauri): associação, segunda instância e arrastar-e-soltar. */
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    const openPath = async (path: string) => {
      try {
        loadNativeDocument(await readNativeDocument(path));
      } catch {
        window.alert('Não foi possível abrir o arquivo selecionado.');
      }
    };

    void (async () => {
      unlisten = await onOpenFileRequest((path) => void openPath(path));
      if (cancelled) {
        unlisten();
        return;
      }
      if (!pendingFileTakenRef.current) {
        pendingFileTakenRef.current = true;
        const pending = await takePendingFile().catch(() => null);
        if (pending && !cancelled) await openPath(pending);
      }
    })();

    return () => {
      cancelled = true;
      unlisten?.();
    };
  }, [loadNativeDocument]);

  /* Título da janela/documento acompanha o arquivo e as alterações */
  useEffect(() => {
    const title = `${isDirty ? '● ' : ''}${fileName} — ZendeX Editor`;
    document.title = title;
    if (isTauri()) void setNativeWindowTitle(title).catch(() => {});
  }, [fileName, isDirty]);

  /* Atalhos de teclado */
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'tab') {
        e.preventDefault();
        setTabsState((previous) => cycleTab(previous, e.shiftKey ? -1 : 1));
        setCursor({ line: 1, column: 1 });
      } else if (key === 'w') {
        // No navegador o Ctrl+W pode ser do próprio navegador; no
        // desktop/PWA ele fecha a aba ativa.
        e.preventDefault();
        handleCloseTab(tab.id);
      } else if (key === '0') {
        e.preventDefault();
        setEditorFontSize(DEFAULT_FONT_SIZE);
        setPreviewFontSize(DEFAULT_FONT_SIZE);
      } else if (key === '+' || key === '=') {
        e.preventDefault();
        setEditorFontSize((size) => stepFontSize(size, 1));
      } else if (key === '-') {
        e.preventDefault();
        setEditorFontSize((size) => stepFontSize(size, -1));
      } else if (key === 's' && e.shiftKey) {
        e.preventDefault();
        void handleSaveAs();
      } else if (key === 's') {
        e.preventDefault();
        void handleSave();
      } else if (key === 'o') {
        e.preventDefault();
        void handleOpen();
      } else if (key === 'p' && isDocument) {
        e.preventDefault();
        handleExportPdf();
      } else if (key === 'f' || key === 'h') {
        if (!(e.target instanceof HTMLElement) || !e.target.closest('.cm-editor')) {
          e.preventDefault();
          void handleFind();
        }
      } else if (key === 'b' && language === 'markdown') {
        e.preventDefault();
        editorHandleRef.current?.insertText('**', '**');
      } else if (key === 'i' && language === 'markdown') {
        e.preventDefault();
        editorHandleRef.current?.insertText('*', '*');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    handleCloseTab,
    handleExportPdf,
    handleFind,
    handleOpen,
    handleSave,
    handleSaveAs,
    isDocument,
    language,
    tab.id,
  ]);

  const menus: MenuDef[] = [
    {
      label: 'Arquivo',
      items: [
        { label: 'Novo', shortcut: 'Ctrl+N', onSelect: () => handleNew() },
        { label: 'Novo Markdown', onSelect: () => handleNew('markdown') },
        { label: 'Novo LaTeX', onSelect: () => handleNew('latex') },
        { label: 'Novo código', onSelect: () => handleNew('text') },
        {
          label: 'Novo a partir de modelo...',
          onSelect: () => setModal('templates'),
        },
        { separator: true },
        { label: 'Abrir...', shortcut: 'Ctrl+O', onSelect: () => void handleOpen() },
        { label: 'Salvar', shortcut: 'Ctrl+S', onSelect: () => void handleSave() },
        {
          label: 'Salvar como...',
          shortcut: 'Ctrl+Shift+S',
          onSelect: () => void handleSaveAs(),
        },
        {
          label: 'Fechar aba',
          shortcut: 'Ctrl+W',
          onSelect: () => handleCloseTab(tab.id),
        },
        { separator: true },
        {
          label: `Exportar .${languageDef.defaultExtension}`,
          onSelect: () => void handleExport(),
        },
        {
          label: 'Exportar HTML...',
          onSelect: () => void handleExportHtml(),
        },
        {
          label: 'Gerar PDF...',
          shortcut: 'Ctrl+P',
          disabled: !isDocument,
          onSelect: handleExportPdf,
        },
        {
          label: 'Cabeçalho e rodapé...',
          disabled: !isDocument,
          onSelect: () => setModal('headerFooter'),
        },
        ...(installPrompt
          ? [
              { separator: true },
              { label: 'Instalar aplicativo', onSelect: () => void handleInstall() },
            ]
          : []),
      ],
    },
    {
      label: 'Editar',
      items: [
        { label: 'Desfazer', shortcut: 'Ctrl+Z', onSelect: () => void editAction('undo') },
        { label: 'Refazer', shortcut: 'Ctrl+Y', onSelect: () => void editAction('redo') },
        { separator: true },
        { label: 'Recortar', shortcut: 'Ctrl+X', onSelect: () => void editAction('cut') },
        { label: 'Copiar', shortcut: 'Ctrl+C', onSelect: () => void editAction('copy') },
        { label: 'Colar', shortcut: 'Ctrl+V', onSelect: () => void editAction('paste') },
        { separator: true },
        {
          label: 'Selecionar tudo',
          shortcut: 'Ctrl+A',
          onSelect: () => void editAction('selectAll'),
        },
        { label: 'Buscar...', shortcut: 'Ctrl+F', onSelect: () => void handleFind() },
        {
          label: 'Buscar e substituir...',
          shortcut: 'Ctrl+H',
          onSelect: () => void handleFind(),
        },
      ],
    },
    {
      label: 'Exibir',
      items: [
        {
          label: 'Editor',
          checked: effectiveViewMode === 'editor',
          onSelect: () => setViewMode('editor'),
        },
        {
          label: 'Dividido',
          checked: effectiveViewMode === 'split',
          disabled: !hasPreview,
          onSelect: () => setViewMode('split'),
        },
        {
          label: 'Preview',
          checked: effectiveViewMode === 'preview',
          disabled: !hasPreview,
          onSelect: () => setViewMode('preview'),
        },
        { separator: true },
        {
          label: 'Sumário',
          checked: showOutline,
          disabled: !isDocument,
          onSelect: () => setShowOutline(!showOutline),
        },
        {
          label: 'Rolagem sincronizada',
          checked: syncScroll,
          disabled: !isDocument,
          onSelect: () => setSyncScroll(!syncScroll),
        },
        { separator: true },
        {
          label: 'Aumentar zoom (até 800%)',
          shortcut: 'Ctrl++',
          onSelect: () => setEditorFontSize((size) => stepFontSize(size, 1)),
        },
        {
          label: 'Diminuir zoom',
          shortcut: 'Ctrl+-',
          onSelect: () => setEditorFontSize((size) => stepFontSize(size, -1)),
        },
        {
          label: 'Zoom padrão',
          shortcut: 'Ctrl+0',
          onSelect: () => {
            setEditorFontSize(DEFAULT_FONT_SIZE);
            setPreviewFontSize(DEFAULT_FONT_SIZE);
          },
        },
        { separator: true },
        ...LANGUAGES.map((item) => ({
          label: item.label,
          checked: language === item.id,
          onSelect: () => selectLanguage(item.id),
        })),
        { separator: true },
        {
          label: 'Tema escuro',
          checked: darkMode,
          onSelect: () => setDarkMode(!darkMode),
        },
      ],
    },
    {
      label: 'Ajuda',
      items: [
        { label: 'Atalhos de teclado', onSelect: () => setModal('shortcuts') },
        { label: 'Sobre o ZendeX', onSelect: () => setModal('about') },
      ],
    },
  ];

  const lineCount = currentContent.split('\n').length;
  const charCount = currentContent.length;
  const wordCount = currentContent.trim()
    ? currentContent.trim().split(/\s+/).length
    : 0;

  /* Cabeçalho/rodapé do PDF */
  const hfVariables = buildVariables(fileName, languageDef.label);
  const hasHeader = sectionHasContent(headerFooter.header);
  const hasFooter = sectionHasContent(headerFooter.footer);
  const renderHeaderFooterRow = (
    section: HeaderFooterSection,
    className: string,
  ) => (
    <div
      className={`${className} hf-${headerFooter.fontSize}${
        headerFooter.showSeparators ? ' hf-separator' : ''
      }`}
    >
      <span className="hf-left">
        {substituteVariables(section.left, hfVariables)}
      </span>
      <span className="hf-center">
        {substituteVariables(section.center, hfVariables)}
      </span>
      <span className="hf-right">
        {substituteVariables(section.right, hfVariables)}
      </span>
    </div>
  );

  const editorReady = useCallback((handle: EditorHandle | null) => {
    editorHandleRef.current = handle;
  }, []);

  const kindButton = (
    kind: 'markdown' | 'latex' | 'code',
    label: string,
    icon: React.ReactNode,
  ) => {
    const active =
      kind === 'code'
        ? languageDef.kind === 'code' || languageDef.kind === 'html'
        : language === kind;
    return (
      <button
        onClick={() => goToKind(kind)}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
          active
            ? 'bg-gradient-to-br from-[#00c8e0] to-[#a855f7] text-[#0a0a0f] font-semibold shadow-sm'
            : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
        }`}
      >
        {icon}
        {label}
      </button>
    );
  };

  return (
    <>
    <div className="app-shell h-screen flex flex-col bg-gray-50 dark:bg-[#121218]">
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept={SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`).join(',')}
        className="hidden"
        onChange={onFileInputChange}
        aria-hidden="true"
        tabIndex={-1}
      />

      <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-white dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36] shadow-sm print:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={`${import.meta.env.BASE_URL}brand/${darkMode ? 'logo-zendex-dark.svg' : 'logo-zendex-light.svg'}`}
            alt="ZendeX"
            className="h-8 w-auto shrink-0"
          />
          <div className="min-w-0">
            <h1 className="sr-only">ZendeX Editor</h1>
            <p
              className="truncate text-xs text-gray-400 dark:text-[#8a8a9e]"
              title={fileName}
            >
              {isDirty ? '● ' : ''}
              {fileName}
              {isDirty ? ' — alterações não salvas' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-gray-100 dark:bg-[#23232e] rounded-xl p-1">
            {kindButton('markdown', 'Markdown', <FileText size={14} />)}
            {kindButton('latex', 'LaTeX', <Sigma size={14} />)}
            {kindButton('code', 'Código', <Code2 size={14} />)}
          </div>

          <div className="flex items-center gap-1 bg-gray-100 dark:bg-[#23232e] rounded-xl p-1">
            <button
              onClick={() => setViewMode('editor')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                effectiveViewMode === 'editor'
                  ? 'bg-white dark:bg-[#2e2e3c] text-cyan-600 dark:text-cyan-300 shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Edit3 size={14} />
              Editor
            </button>
            <button
              onClick={() => setViewMode('split')}
              disabled={!hasPreview}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                effectiveViewMode === 'split'
                  ? 'bg-white dark:bg-[#2e2e3c] text-cyan-600 dark:text-cyan-300 shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Columns size={14} />
              Dividido
            </button>
            <button
              onClick={() => setViewMode('preview')}
              disabled={!hasPreview}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                effectiveViewMode === 'preview'
                  ? 'bg-white dark:bg-[#2e2e3c] text-cyan-600 dark:text-cyan-300 shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Eye size={14} />
              Preview
            </button>
          </div>
        </div>
      </header>

      <MenuBar menus={menus} />

      <TabBar
        tabs={tabsState.tabs}
        activeTabId={tabsState.activeTabId}
        onActivate={activateTabById}
        onClose={handleCloseTab}
        onNew={() => handleNew()}
        onMove={(tabId, targetIndex) =>
          setTabsState((previous) => moveTab(previous, tabId, targetIndex))
        }
      />

      {effectiveViewMode !== 'preview' && language === 'markdown' && (
        <div className="print:hidden">
          <Toolbar
            insertText={(before, after) =>
              editorHandleRef.current?.insertText(before, after)
            }
            insertLine={(prefix) =>
              editorHandleRef.current?.insertLine(prefix)
            }
          />
        </div>
      )}
      {effectiveViewMode !== 'preview' && language === 'latex' && (
        <div className="print:hidden">
          <LatexToolbar
            insertText={(text) =>
              editorHandleRef.current?.insertPlainText(text)
            }
            wrapSelection={(before, after) =>
              editorHandleRef.current?.wrapSelection(before, after)
            }
          />
        </div>
      )}

      <main className="flex-1 flex min-h-0 overflow-hidden bg-gray-50 dark:bg-[#121218]">
        {showOutline && isDocument && (
          <OutlinePanel
            items={outlineItems}
            onSelect={(item) => void goToOutlineItem(item)}
            onClose={() => setShowOutline(false)}
          />
        )}
        {effectiveViewMode !== 'preview' && (
          <div
            className={`flex-1 min-w-0 border-r border-gray-200 dark:border-[#2a2a36] bg-white dark:bg-[#1a1a22] print:hidden ${effectiveViewMode === 'editor' ? 'w-full' : 'w-1/2'}`}
          >
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center text-sm text-gray-400 dark:text-[#8a8a9e]">
                  Carregando editor…
                </div>
              }
            >
            {language === 'markdown' ? (
              <Editor
                content={currentContent}
                darkMode={darkMode}
                documentKey={tab.id}
                onChange={setCurrentContent}
                onReady={editorReady}
                onScrollRatio={onEditorScrollRatio}
                onCursorChange={setCursor}
                fontSize={editorFontSize}
                onZoomWheel={zoomEditorByWheel}
                onFiles={(files) => void handleEditorFiles(files)}
              />
            ) : language === 'latex' ? (
              <LatexEditor
                content={currentContent}
                darkMode={darkMode}
                documentKey={tab.id}
                onChange={setCurrentContent}
                onReady={editorReady}
                onScrollRatio={onEditorScrollRatio}
                onCursorChange={setCursor}
                fontSize={editorFontSize}
                onZoomWheel={zoomEditorByWheel}
                onFiles={(files) => void handleEditorFiles(files)}
              />
            ) : (
              <div className="flex flex-col h-full min-h-0">
                <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36]">
                  <span className="text-sm font-medium text-gray-600 dark:text-[#c9c9d6] flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: languageAccent(language) }}
                    ></span>
                    Editor de código
                  </span>
                  <span
                    className="text-xs font-medium"
                    style={{ color: languageAccent(language) }}
                  >
                    {languageDef.label}
                  </span>
                </div>
                <div className="flex-1 min-h-0">
                  <CodeEditor
                    value={currentContent}
                    language={language}
                    darkMode={darkMode}
                    documentKey={tab.id}
                    ariaLabel={`Editor ${languageDef.label}`}
                    placeholderText={`Comece a escrever seu código ${languageDef.label} aqui...`}
                    onChange={setCurrentContent}
                    onReady={editorReady}
                    onCursorChange={setCursor}
                    fontSize={editorFontSize}
                    onZoomWheel={zoomEditorByWheel}
                    onFiles={(files) => void handleEditorFiles(files)}
                  />
                </div>
              </div>
            )}
            </Suspense>
          </div>
        )}

        {effectiveViewMode !== 'editor' && hasPreview && (
          <div
            className={`flex-1 min-w-0 bg-white dark:bg-[#1a1a22] ${
              effectiveViewMode === 'preview' ? 'w-full' : 'w-1/2'
            }`}
          >
            {language === 'markdown' ? (
              <Preview
                content={previewContent}
                scrollRef={previewScrollRef}
                onScrollRatio={onPreviewScrollRatio}
                fontSize={previewFontSize}
                onZoomWheel={zoomPreviewByWheel}
              />
            ) : language === 'latex' ? (
              <LatexPreview
                content={previewContent}
                scrollRef={previewScrollRef}
                onScrollRatio={onPreviewScrollRatio}
                fontSize={previewFontSize}
                onZoomWheel={zoomPreviewByWheel}
              />
            ) : (
              <HtmlPreview content={previewContent} />
            )}
          </div>
        )}
      </main>

      <div className="print:hidden">
        <StatusBar
          wordCount={wordCount}
          charCount={charCount}
          lineCount={lineCount}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode(!darkMode)}
          onExport={() => void handleExport()}
          fileName={fileName}
          isDirty={isDirty}
          language={language}
          onLanguageChange={selectLanguage}
          cursor={cursor}
          editorFontSize={editorFontSize}
          onResetZoom={() => setEditorFontSize(DEFAULT_FONT_SIZE)}
        />
      </div>

      {modal && modal !== 'headerFooter' && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={
            modal === 'shortcuts'
              ? 'Atalhos de teclado'
              : modal === 'templates'
                ? 'Novo a partir de modelo'
                : 'Sobre o ZendeX'
          }
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1a1a22] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <h2 className="text-lg font-bold text-gray-800 dark:text-[#e8e8f0]">
                {modal === 'shortcuts'
                  ? 'Atalhos de teclado'
                  : modal === 'templates'
                    ? 'Novo a partir de modelo'
                    : 'Sobre o ZendeX'}
              </h2>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700"
              >
                <X size={18} />
              </button>
            </div>
            {modal === 'templates' ? (
              <div className="space-y-1">
                {templates.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => handleTemplate(template)}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-cyan-50 dark:hover:bg-gray-700"
                  >
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{
                        backgroundColor: languageAccent(template.language),
                      }}
                      aria-hidden
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-gray-800 dark:text-[#e8e8f0]">
                        {template.label}
                      </span>
                      <span className="block truncate text-xs text-gray-400 dark:text-[#8a8a9e]">
                        {template.description}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ) : modal === 'shortcuts' ? (
              <dl className="space-y-2 text-sm text-gray-600 dark:text-[#c9c9d6]">
                {[
                  ['Ctrl+O', 'Abrir documento ou código'],
                  ['Ctrl+S', 'Salvar'],
                  ['Ctrl+Shift+S', 'Salvar como'],
                  ['Ctrl+P', 'Gerar PDF (Markdown/LaTeX)'],
                  ['Ctrl+Tab / Ctrl+Shift+Tab', 'Próxima / anterior aba'],
                  ['Ctrl+W', 'Fechar aba (desktop/PWA)'],
                  ['Ctrl+roda do mouse', 'Zoom do editor ou do preview (50% a 800%)'],
                  ['Ctrl++ / Ctrl+- / Ctrl+0', 'Zoom do editor'],
                  ['Ctrl+F', 'Buscar no editor'],
                  ['Ctrl+H', 'Buscar e substituir'],
                  ['Ctrl+B / Ctrl+I', 'Negrito / itálico (Markdown)'],
                  ['Ctrl+Z / Ctrl+Y', 'Desfazer / refazer'],
                  ['Ctrl+X / C / V', 'Recortar / copiar / colar'],
                  ['Ctrl+/', 'Comentar/descomentar linha'],
                  ['Alt+clique', 'Cursor adicional (seleção múltipla)'],
                  ['Esc', 'Fechar menu ou janela'],
                ].map(([keys, desc]) => (
                  <div key={keys} className="flex items-center justify-between gap-4">
                    <dt>
                      <kbd className="rounded bg-gray-100 dark:bg-[#23232e] px-2 py-0.5 font-mono text-xs">
                        {keys}
                      </kbd>
                    </dt>
                    <dd>{desc}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <div className="space-y-3 text-sm text-gray-600 dark:text-[#c9c9d6]">
                <p>
                  <strong className="text-gray-800 dark:text-[#e8e8f0]">
                    ZendeX Editor
                  </strong>{' '}
                  — editor de Markdown, LaTeX, HTML e código, com preview em
                  tempo real para documentos.
                </p>
                <p>
                  Vários documentos em abas, cores por linguagem, zoom com
                  Ctrl+roda, imagens embutidas, exportar HTML e PDF, PWA
                  instalável e versão desktop Tauri.
                </p>
                <p className="text-xs text-gray-400">Versão 0.6.2</p>
              </div>
            )}
          </div>
        </div>
      )}

    {modal === 'headerFooter' && (
      <Suspense fallback={null}>
        <HeaderFooterModal
          config={headerFooter}
          variables={hfVariables}
          onChange={updateHeaderFooter}
          onClose={() => setModal(null)}
          onGeneratePdf={() => {
            setModal(null);
            setTimeout(handleExportPdf, 50);
          }}
        />
      </Suspense>
    )}
    </div>

    {/* Área de impressão (Gerar PDF): só documento Markdown/LaTeX. */}
    {isDocument && (
    <div className="print-document" aria-hidden="true">
      {headerFooter.showPageNumbers && (
        <style>{`
          @page {
            @bottom-${headerFooter.pageNumberPosition} {
              content: "Página " counter(page) " de " counter(pages);
              font-family: "Inter", -apple-system, "Segoe UI", Roboto, sans-serif;
              font-size: ${headerFooter.fontSize === 'medium' ? '9.5pt' : '8.5pt'};
              color: #787774;
              vertical-align: top;
              padding-top: 10pt;
            }
          }
        `}</style>
      )}
      {hasHeader || hasFooter ? (
        <table className="print-layout">
          {hasHeader && (
            <thead>
              <tr>
                <td>{renderHeaderFooterRow(headerFooter.header, 'print-header')}</td>
              </tr>
            </thead>
          )}
          {hasFooter && (
            <tfoot>
              <tr>
                <td>{renderHeaderFooterRow(headerFooter.footer, 'print-footer')}</td>
              </tr>
            </tfoot>
          )}
          <tbody>
            <tr>
              <td>
                <DocumentContent
                  mode={language === 'latex' ? 'latex' : 'markdown'}
                  content={currentContent}
                  className="notion-document"
                />
              </td>
            </tr>
          </tbody>
        </table>
      ) : (
        <DocumentContent
          mode={language === 'latex' ? 'latex' : 'markdown'}
          content={currentContent}
          className="notion-document"
        />
      )}
    </div>
    )}
    </>
  );
}

export default App;

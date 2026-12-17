import {
  lazy,
  Suspense,
  useState,
  useCallback,
  useEffect,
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
import type { CursorPosition } from './components/CodeEditor';
import { MenuBar, type MenuDef } from './components/MenuBar';
import { DocumentContent } from './components/DocumentContent';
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
  untitledFileName,
  type LanguageId,
} from './lib/languages';
import {
  parsePersistedState,
  slotForLanguage,
  type DocumentSlot,
  type DocumentState,
  type PersistedAppState,
  type SlotId,
  type ViewMode,
} from './lib/documentState';
import type { EditorHandle } from './lib/editorCommands';
import { DEFAULT_CONTENT } from './hooks/useMarkdown';
import { DEFAULT_LATEX } from './hooks/useLatex';

// CodeMirror fora do chunk inicial: o núcleo do editor (~430 kB) só
// baixa quando a interface monta, e cada linguagem é um chunk próprio.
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

type ModalKind = 'shortcuts' | 'about' | 'headerFooter' | null;

const STORAGE_KEY = 'zendex-editor-state-v1';

function loadPersisted(): PersistedAppState {
  try {
    return parsePersistedState(localStorage.getItem(STORAGE_KEY), {
      markdownContent: DEFAULT_CONTENT,
      latexContent: DEFAULT_LATEX,
    });
  } catch {
    return parsePersistedState(null, {
      markdownContent: DEFAULT_CONTENT,
      latexContent: DEFAULT_LATEX,
    });
  }
}

const persisted = loadPersisted();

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

function downloadFile(name: string, content: string, language: LanguageId) {
  const mime = languageById(language).mimeType;
  const blob = new Blob([content], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function App() {
  const [documentState, setDocumentState] = useState<DocumentState>(
    persisted.document,
  );
  const [viewMode, setViewMode] = useState<ViewMode>(persisted.viewMode);
  const [darkMode, setDarkMode] = useState<boolean>(persisted.darkMode);
  const [syncScroll, setSyncScroll] = useState<boolean>(persisted.syncScroll);
  const [modal, setModal] = useState<ModalKind>(null);
  const [headerFooter, setHeaderFooter] =
    useState<HeaderFooterConfig>(loadHeaderFooter);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [cursor, setCursor] = useState<CursorPosition>({ line: 1, column: 1 });
  // Muda ao abrir/novo/trocar de slot: recria o CodeMirror e zera o
  // histórico, para o Ctrl+Z não voltar ao documento anterior.
  const [documentKey, setDocumentKey] = useState(0);

  const fileHandlesRef = useRef<Record<SlotId, FileHandleLike | null>>({
    markdown: null,
    latex: null,
    code: null,
  });
  const desktopPathsRef = useRef<Record<SlotId, string | null>>({
    markdown: null,
    latex: null,
    code: null,
  });
  const pendingFileTakenRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorHandleRef = useRef<EditorHandle | null>(null);
  const previewScrollRef = useRef<HTMLDivElement>(null);
  const scrollSyncSourceRef = useRef<'editor' | 'preview' | null>(null);
  const scrollSyncTimerRef = useRef<number | undefined>(undefined);

  const activeSlot = documentState.activeSlot;
  const slot = documentState.slots[activeSlot];
  const language = slot.language;
  const languageDef = languageById(language);
  const currentContent = slot.content;
  const fileName = slot.fileName;
  const isDirty = slot.isDirty;
  const isDocument = isDocumentLanguage(language);
  const hasPreview = languageDef.kind !== 'code';
  const effectiveViewMode: ViewMode = hasPreview ? viewMode : 'editor';

  const updateSlot = useCallback(
    (slotId: SlotId, patch: Partial<DocumentSlot>) => {
      setDocumentState((previous) => ({
        ...previous,
        slots: {
          ...previous.slots,
          [slotId]: { ...previous.slots[slotId], ...patch },
        },
      }));
    },
    [],
  );

  const setCurrentContent = useCallback(
    (content: string) => {
      setDocumentState((previous) => {
        const current = previous.slots[previous.activeSlot];
        if (current.content === content) return previous;
        return {
          ...previous,
          slots: {
            ...previous.slots,
            [previous.activeSlot]: { ...current, content, isDirty: true },
          },
        };
      });
    },
    [],
  );

  /* Tema escuro */
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  /* Autosave (com debounce: documento grande não serializa a cada tecla) */
  const persistedRef = useRef<PersistedAppState>(persisted);
  useEffect(() => {
    const state: PersistedAppState = {
      version: 2,
      document: documentState,
      viewMode,
      darkMode,
      syncScroll,
    };
    persistedRef.current = state;
    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // localStorage indisponível/cheio: o editor continua funcionando.
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [documentState, viewMode, darkMode, syncScroll]);

  useEffect(() => {
    const flush = () => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify(persistedRef.current),
        );
      } catch {
        // Sem autosave ao fechar: nada a fazer.
      }
    };
    window.addEventListener('beforeunload', flush);
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  /* Preview com leve debounce só em documento grande. */
  const [debouncedPreview, setDebouncedPreview] = useState({
    documentKey,
    content: currentContent,
  });
  useEffect(() => {
    if (currentContent.length < 30000) return;
    const timer = window.setTimeout(
      () => setDebouncedPreview({ documentKey, content: currentContent }),
      150,
    );
    return () => window.clearTimeout(timer);
  }, [currentContent, documentKey]);
  const previewContent =
    currentContent.length < 30000 ||
    debouncedPreview.documentKey !== documentKey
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

  const confirmDiscardSlot = useCallback(
    (slotId: SlotId): boolean => {
      const target = documentState.slots[slotId];
      if (!target.isDirty) return true;
      return window.confirm(
        `Há alterações não salvas em "${target.fileName}". Descartar e continuar?`,
      );
    },
    [documentState],
  );

  const activateSlot = useCallback((slotId: SlotId) => {
    setDocumentState((previous) =>
      previous.activeSlot === slotId
        ? previous
        : { ...previous, activeSlot: slotId },
    );
    setDocumentKey((key) => key + 1);
    setCursor({ line: 1, column: 1 });
  }, []);

  const selectLanguage = useCallback(
    (next: LanguageId) => {
      const slotId = slotForLanguage(next);
      if (slotId === 'code') {
        updateSlot('code', { language: next });
      }
      if (slotId !== activeSlot) activateSlot(slotId);
    },
    [activeSlot, activateSlot, updateSlot],
  );

  const blankDocument = useCallback(
    (targetLanguage: LanguageId) => {
      const slotId = slotForLanguage(targetLanguage);
      fileHandlesRef.current[slotId] = null;
      desktopPathsRef.current[slotId] = null;
      setDocumentState((previous) => ({
        activeSlot: slotId,
        slots: {
          ...previous.slots,
          [slotId]: {
            content: '',
            fileName: untitledFileName(targetLanguage),
            language: targetLanguage,
            isDirty: false,
          },
        },
      }));
      setDocumentKey((key) => key + 1);
      setCursor({ line: 1, column: 1 });
    },
    [],
  );

  const handleNew = useCallback(
    (targetLanguage: LanguageId = language) => {
      const slotId = slotForLanguage(targetLanguage);
      if (confirmDiscardSlot(slotId)) blankDocument(targetLanguage);
    },
    [blankDocument, confirmDiscardSlot, language],
  );

  const handleClose = useCallback(() => {
    if (confirmDiscardSlot(activeSlot)) blankDocument(language);
  }, [activeSlot, blankDocument, confirmDiscardSlot, language]);

  /** Carrega texto num slot (abrir arquivo web/desktop/arrastar). */
  const loadText = useCallback(
    (
      name: string,
      content: string,
      handle: FileHandleLike | null,
      desktopPath: string | null,
    ): boolean => {
      const detected = languageForFileName(name).id;
      const slotId = slotForLanguage(detected);
      if (!confirmDiscardSlot(slotId)) return false;
      fileHandlesRef.current[slotId] = handle;
      desktopPathsRef.current[slotId] = desktopPath;
      setDocumentState((previous) => ({
        activeSlot: slotId,
        slots: {
          ...previous.slots,
          [slotId]: {
            content,
            fileName: name,
            language: detected,
            isDirty: false,
          },
        },
      }));
      setDocumentKey((key) => key + 1);
      setCursor({ line: 1, column: 1 });
      if (languageById(detected).kind !== 'code') setViewMode('split');
      return true;
    },
    [confirmDiscardSlot],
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
        const [handle] = await picker({
          types: [
            {
              description: 'Documentos e código',
              accept: {
                'text/plain': SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`),
              },
            },
          ],
          multiple: false,
        });
        if (handle) await loadFile(await handle.getFile(), handle);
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
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) await loadFile(file, null);
    },
    [loadFile],
  );

  const writeToHandle = useCallback(
    async (handle: FileHandleLike) => {
      const writable = await handle.createWritable();
      await writable.write(currentContent);
      await writable.close();
    },
    [currentContent],
  );

  const handleSave = useCallback(async () => {
    const suggested = ensureFileExtension(fileName, language);
    if (isTauri()) {
      const path = desktopPathsRef.current[activeSlot];
      if (path) {
        try {
          await writeNativeDocument(path, currentContent);
          updateSlot(activeSlot, { isDirty: false });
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
          desktopPathsRef.current[activeSlot] = saved.path;
          updateSlot(activeSlot, { fileName: saved.name, isDirty: false });
        }
      } catch {
        window.alert('Não foi possível salvar o arquivo.');
      }
      return;
    }
    const handle = fileHandlesRef.current[activeSlot];
    if (handle) {
      try {
        await writeToHandle(handle);
        updateSlot(activeSlot, { isDirty: false });
        return;
      } catch {
        // Sem permissão/arquivo sumiu: baixa como alternativa.
      }
    }
    downloadFile(suggested, currentContent, language);
    updateSlot(activeSlot, { fileName: suggested, isDirty: false });
  }, [activeSlot, currentContent, fileName, language, updateSlot, writeToHandle]);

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
          desktopPathsRef.current[activeSlot] = saved.path;
          fileHandlesRef.current[activeSlot] = null;
          // Salvar como pode trocar a extensão/linguagem do slot de código.
          const detected = languageForFileName(saved.name).id;
          updateSlot(activeSlot, {
            fileName: saved.name,
            isDirty: false,
            ...(activeSlot === 'code' ? { language: detected } : {}),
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
        await writeToHandle(handle);
        fileHandlesRef.current[activeSlot] = handle;
        const detected = languageForFileName(handle.name).id;
        updateSlot(activeSlot, {
          fileName: handle.name,
          isDirty: false,
          ...(activeSlot === 'code' ? { language: detected } : {}),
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
    fileHandlesRef.current[activeSlot] = null;
    desktopPathsRef.current[activeSlot] = null;
    updateSlot(activeSlot, { fileName: finalName, isDirty: false });
  }, [
    activeSlot,
    currentContent,
    fileName,
    language,
    languageDef,
    updateSlot,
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
      if (key === 's' && e.shiftKey) {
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
        // O painel de busca/substituição do CodeMirror também escuta;
        // aqui garantimos que ele abra mesmo com o foco fora do editor.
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
    handleExportPdf,
    handleFind,
    handleOpen,
    handleSave,
    handleSaveAs,
    isDocument,
    language,
  ]);

  const menus: MenuDef[] = [
    {
      label: 'Arquivo',
      items: [
        { label: 'Novo', onSelect: () => handleNew() },
        { label: 'Novo Markdown', onSelect: () => handleNew('markdown') },
        { label: 'Novo LaTeX', onSelect: () => handleNew('latex') },
        { label: 'Novo código', onSelect: () => handleNew('text') },
        { separator: true },
        { label: 'Abrir...', shortcut: 'Ctrl+O', onSelect: () => void handleOpen() },
        { label: 'Salvar', shortcut: 'Ctrl+S', onSelect: () => void handleSave() },
        {
          label: 'Salvar como...',
          shortcut: 'Ctrl+Shift+S',
          onSelect: () => void handleSaveAs(),
        },
        { label: 'Fechar documento', onSelect: handleClose },
        { separator: true },
        {
          label: `Exportar .${languageDef.defaultExtension}`,
          onSelect: () => void handleExport(),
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
          label: 'Rolagem sincronizada',
          checked: syncScroll,
          disabled: !isDocument,
          onSelect: () => setSyncScroll(!syncScroll),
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

  return (
    <>
    <div className="app-shell h-screen flex flex-col bg-gray-50 dark:bg-[#121218]">
      <input
        ref={fileInputRef}
        type="file"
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
            <button
              onClick={() => selectLanguage('markdown')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                activeSlot === 'markdown'
                  ? 'bg-gradient-to-br from-[#00c8e0] to-[#a855f7] text-[#0a0a0f] font-semibold shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <FileText size={14} />
              Markdown
            </button>
            <button
              onClick={() => selectLanguage('latex')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                activeSlot === 'latex'
                  ? 'bg-gradient-to-br from-[#00c8e0] to-[#a855f7] text-[#0a0a0f] font-semibold shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Sigma size={14} />
              LaTeX
            </button>
            <button
              onClick={() => selectLanguage(documentState.slots.code.language)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                activeSlot === 'code'
                  ? 'bg-gradient-to-br from-[#00c8e0] to-[#a855f7] text-[#0a0a0f] font-semibold shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Code2 size={14} />
              Código
            </button>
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
                documentKey={documentKey}
                onChange={setCurrentContent}
                onReady={editorReady}
                onScrollRatio={onEditorScrollRatio}
                onCursorChange={setCursor}
              />
            ) : language === 'latex' ? (
              <LatexEditor
                content={currentContent}
                darkMode={darkMode}
                documentKey={documentKey}
                onChange={setCurrentContent}
                onReady={editorReady}
                onScrollRatio={onEditorScrollRatio}
                onCursorChange={setCursor}
              />
            ) : (
              <div className="flex flex-col h-full min-h-0">
                <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-[#1a1a22] border-b border-gray-100 dark:border-[#2a2a36]">
                  <span className="text-sm font-medium text-gray-600 dark:text-[#c9c9d6] flex items-center gap-2">
                    <span className="w-2 h-2 bg-[#a855f7] rounded-full"></span>
                    Editor de código
                  </span>
                  <span className="text-xs text-gray-400 dark:text-[#8a8a9e]">
                    {languageDef.label}
                  </span>
                </div>
                <div className="flex-1 min-h-0">
                  <CodeEditor
                    value={currentContent}
                    language={language}
                    darkMode={darkMode}
                    documentKey={documentKey}
                    ariaLabel={`Editor ${languageDef.label}`}
                    placeholderText={`Comece a escrever seu código ${languageDef.label} aqui...`}
                    onChange={setCurrentContent}
                    onReady={editorReady}
                    onCursorChange={setCursor}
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
              />
            ) : language === 'latex' ? (
              <LatexPreview
                content={previewContent}
                scrollRef={previewScrollRef}
                onScrollRatio={onPreviewScrollRatio}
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
        />
      </div>

      {modal && modal !== 'headerFooter' && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 print:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={modal === 'shortcuts' ? 'Atalhos de teclado' : 'Sobre o ZendeX'}
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#1a1a22] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between">
              <h2 className="text-lg font-bold text-gray-800 dark:text-[#e8e8f0]">
                {modal === 'shortcuts' ? 'Atalhos de teclado' : 'Sobre o ZendeX'}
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
            {modal === 'shortcuts' ? (
              <dl className="space-y-2 text-sm text-gray-600 dark:text-[#c9c9d6]">
                {[
                  ['Ctrl+O', 'Abrir documento ou código'],
                  ['Ctrl+S', 'Salvar'],
                  ['Ctrl+Shift+S', 'Salvar como'],
                  ['Ctrl+P', 'Gerar PDF (Markdown/LaTeX)'],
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
                  Abra, edite e salve documentos e arquivos de código
                  (Python, C, C++, C#, Java, Rust e mais), com salvamento
                  automático, PWA instalável e versão desktop Tauri.
                </p>
                <p className="text-xs text-gray-400">Versão 0.5.0</p>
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

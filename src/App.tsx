import { lazy, Suspense, useState, useCallback, useEffect, useRef, type ChangeEvent } from 'react';
import {
  Columns,
  Eye,
  Edit3,
  FileText,
  Sigma,
  X,
} from 'lucide-react';
import { Editor } from './components/Editor';
import { Preview } from './components/Preview';
import { Toolbar } from './components/Toolbar';
import { StatusBar } from './components/StatusBar';
import { LatexEditor } from './components/LatexEditor';
import { LatexPreview } from './components/LatexPreview';
import { LatexToolbar } from './components/LatexToolbar';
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
  modeForFileName,
  onOpenFileRequest,
  openNativeDocument,
  readNativeDocument,
  saveNativeDocumentAs,
  setNativeWindowTitle,
  takePendingFile,
  writeNativeDocument,
  type NativeDocument,
} from './lib/desktop';
import { useMarkdown } from './hooks/useMarkdown';
import { useLatex } from './hooks/useLatex';

// Modal de cabeçalho/rodapé sob demanda: fora do bundle inicial.
const HeaderFooterModal = lazy(() =>
  import('./components/HeaderFooterModal').then((module) => ({
    default: module.HeaderFooterModal,
  })),
);

type ViewMode = 'split' | 'editor' | 'preview';
type EditorMode = 'markdown' | 'latex';
type ModalKind = 'shortcuts' | 'about' | 'headerFooter' | null;

const STORAGE_KEY = 'zendex-editor-state-v1';
const UNTITLED_MD = 'sem-titulo.md';
const UNTITLED_TEX = 'sem-titulo.tex';

interface PersistedState {
  mdContent?: string;
  latexContent?: string;
  fileName?: string;
  editorMode?: EditorMode;
  viewMode?: ViewMode;
  darkMode?: boolean;
  isDirty?: boolean;
}

function loadPersisted(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedState) : {};
  } catch {
    return {};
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

function extensionFor(mode: EditorMode): string {
  return mode === 'markdown' ? 'md' : 'tex';
}

function ensureExtension(name: string, mode: EditorMode): string {
  const clean = name.trim() || (mode === 'markdown' ? UNTITLED_MD : UNTITLED_TEX);
  return /\.(md|markdown|tex|txt)$/i.test(clean)
    ? clean
    : `${clean}.${extensionFor(mode)}`;
}

function downloadFile(name: string, content: string, mode: EditorMode) {
  const mime = mode === 'markdown' ? 'text/markdown' : 'text/plain';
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
  const {
    content: mdContent,
    setContent: setMdContent,
    insertText: mdInsertText,
    insertLine: mdInsertLine,
    wordCount,
    charCount,
    lineCount,
  } = useMarkdown(persisted.mdContent);

  const {
    content: latexContent,
    setContent: setLatexContent,
    insertText: latexInsertText,
    wrapSelection: latexWrapSelection,
    lineCount: latexLineCount,
    charCount: latexCharCount,
  } = useLatex(persisted.latexContent);

  const [viewMode, setViewMode] = useState<ViewMode>(persisted.viewMode ?? 'split');
  const [editorMode, setEditorMode] = useState<EditorMode>(persisted.editorMode ?? 'markdown');
  const [darkMode, setDarkMode] = useState<boolean>(persisted.darkMode ?? true);
  const [fileName, setFileName] = useState<string>(
    persisted.fileName ?? UNTITLED_MD,
  );
  const [isDirty, setIsDirty] = useState<boolean>(persisted.isDirty ?? false);
  const [modal, setModal] = useState<ModalKind>(null);
  const [headerFooter, setHeaderFooter] =
    useState<HeaderFooterConfig>(loadHeaderFooter);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);

  const fileHandleRef = useRef<FileHandleLike | null>(null);
  // Desktop (Tauri): caminho do documento aberto no disco, se houver.
  const desktopPathRef = useRef<string | null>(null);
  const pendingFileTakenRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Evita marcar como "alterado" quando o conteúdo muda por abrir/novo/fechar.
  const suppressDirtyRef = useRef(false);
  const firstRenderRef = useRef(true);

  const currentContent = editorMode === 'markdown' ? mdContent : latexContent;
  const setCurrentContent =
    editorMode === 'markdown' ? setMdContent : setLatexContent;

  /* Tema escuro */
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  /* Autosave: restaura documento, nome, modo e tema ao recarregar */
  useEffect(() => {
    try {
      const state: PersistedState = {
        mdContent,
        latexContent,
        fileName,
        editorMode,
        viewMode,
        darkMode,
        isDirty,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // localStorage indisponível/cheio: o editor continua funcionando.
    }
  }, [mdContent, latexContent, fileName, editorMode, viewMode, darkMode, isDirty]);

  /* Cabeçalho/rodapé do PDF: configuração salva no navegador */
  const updateHeaderFooter = useCallback((config: HeaderFooterConfig) => {
    setHeaderFooter(config);
    saveHeaderFooter(config);
  }, []);

  /* Indicador de alterações não salvas */
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    if (suppressDirtyRef.current) {
      suppressDirtyRef.current = false;
      return;
    }
    setIsDirty(true);
  }, [mdContent, latexContent]);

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

  /** Troca o conteúdo sem marcar como alteração do usuário. */
  const replaceContent = useCallback(
    (mode: EditorMode, next: string) => {
      const current = mode === 'markdown' ? mdContent : latexContent;
      if (next !== current) suppressDirtyRef.current = true;
      if (mode === 'markdown') setMdContent(next);
      else setLatexContent(next);
    },
    [mdContent, latexContent, setMdContent, setLatexContent],
  );

  const confirmDiscard = useCallback((): boolean => {
    if (!isDirty) return true;
    return window.confirm(
      `Há alterações não salvas em "${fileName}". Descartar e continuar?`,
    );
  }, [isDirty, fileName]);

  const blankDocument = useCallback(() => {
    replaceContent(editorMode, '');
    fileHandleRef.current = null;
    desktopPathRef.current = null;
    setFileName(editorMode === 'markdown' ? UNTITLED_MD : UNTITLED_TEX);
    setIsDirty(false);
  }, [editorMode, replaceContent]);

  const handleNew = useCallback(() => {
    if (confirmDiscard()) blankDocument();
  }, [confirmDiscard, blankDocument]);

  const handleClose = useCallback(() => {
    if (confirmDiscard()) blankDocument();
  }, [confirmDiscard, blankDocument]);

  const loadFile = useCallback(
    async (file: File, handle: FileHandleLike | null) => {
      const text = await file.text();
      const mode: EditorMode = /\.tex$/i.test(file.name) ? 'latex' : 'markdown';
      replaceContent(mode, text);
      setEditorMode(mode);
      setFileName(file.name);
      fileHandleRef.current = handle;
      desktopPathRef.current = null;
      setIsDirty(false);
    },
    [replaceContent],
  );

  /** Desktop: documento lido do disco pelo caminho nativo. */
  const loadNativeDocument = useCallback(
    (doc: NativeDocument) => {
      const mode = modeForFileName(doc.name);
      replaceContent(mode, doc.content);
      setEditorMode(mode);
      setFileName(doc.name);
      fileHandleRef.current = null;
      desktopPathRef.current = doc.path;
      setIsDirty(false);
    },
    [replaceContent],
  );

  const handleOpen = useCallback(async () => {
    if (!confirmDiscard()) return;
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
              description: 'Documentos Markdown, LaTeX e texto',
              accept: {
                'text/markdown': ['.md', '.markdown'],
                'text/plain': ['.tex', '.txt'],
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
  }, [confirmDiscard, loadFile, loadNativeDocument]);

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
    if (isTauri()) {
      const path = desktopPathRef.current;
      if (path) {
        try {
          await writeNativeDocument(path, currentContent);
          setIsDirty(false);
          return;
        } catch {
          // Arquivo movido/sem permissão: pede um novo destino abaixo.
        }
      }
      try {
        const saved = await saveNativeDocumentAs(
          ensureExtension(fileName, editorMode),
          editorMode,
          currentContent,
        );
        if (saved) {
          desktopPathRef.current = saved.path;
          setFileName(saved.name);
          setIsDirty(false);
        }
      } catch {
        window.alert('Não foi possível salvar o arquivo.');
      }
      return;
    }
    const handle = fileHandleRef.current;
    if (handle) {
      try {
        await writeToHandle(handle);
        setIsDirty(false);
        return;
      } catch {
        // Sem permissão/arquivo sumiu: baixa como alternativa.
      }
    }
    const name = ensureExtension(fileName, editorMode);
    setFileName(name);
    downloadFile(name, currentContent, editorMode);
    setIsDirty(false);
  }, [currentContent, editorMode, fileName, writeToHandle]);

  const handleSaveAs = useCallback(async () => {
    const suggested = ensureExtension(fileName, editorMode);
    if (isTauri()) {
      try {
        const saved = await saveNativeDocumentAs(
          suggested,
          editorMode,
          currentContent,
        );
        if (saved) {
          desktopPathRef.current = saved.path;
          fileHandleRef.current = null;
          setFileName(saved.name);
          setIsDirty(false);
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
              description:
                editorMode === 'markdown' ? 'Documento Markdown' : 'Documento LaTeX',
              accept:
                editorMode === 'markdown'
                  ? { 'text/markdown': ['.md', '.markdown'] }
                  : { 'text/plain': ['.tex', '.txt'] },
            },
          ],
        });
        await writeToHandle(handle);
        fileHandleRef.current = handle;
        setFileName(handle.name);
        setIsDirty(false);
        return;
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
      }
    }
    const name = window.prompt('Salvar como:', suggested);
    if (!name) return;
    const finalName = ensureExtension(name, editorMode);
    downloadFile(finalName, currentContent, editorMode);
    fileHandleRef.current = null;
    desktopPathRef.current = null;
    setFileName(finalName);
    setIsDirty(false);
  }, [currentContent, editorMode, fileName, writeToHandle]);

  const handleExport = useCallback(async () => {
    if (isTauri()) {
      // No desktop, exportar é salvar uma cópia pelo diálogo nativo,
      // sem trocar o documento atual de caminho.
      try {
        await saveNativeDocumentAs(
          ensureExtension(fileName, editorMode),
          editorMode,
          currentContent,
        );
      } catch {
        window.alert('Não foi possível exportar o arquivo.');
      }
      return;
    }
    downloadFile(
      ensureExtension(fileName, editorMode),
      currentContent,
      editorMode,
    );
  }, [currentContent, editorMode, fileName]);

  const handleExportPdf = useCallback(() => {
    // O título da página vira o nome sugerido do PDF salvo.
    const previousTitle = document.title;
    const baseName = fileName.replace(/\.(md|markdown|tex|txt)$/i, '').trim();
    document.title = baseName || 'documento';
    const restoreTitle = () => {
      document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
  }, [fileName]);

  /* --- Menu Editar: atua sobre a textarea do modo atual --- */
  const activeTextarea = useCallback((): HTMLTextAreaElement | null => {
    return document.getElementById(
      editorMode === 'markdown' ? 'markdown-editor' : 'latex-editor',
    ) as HTMLTextAreaElement | null;
  }, [editorMode]);

  const ensureEditorVisible = useCallback(() => {
    if (viewMode === 'preview') setViewMode('split');
  }, [viewMode]);

  const editAction = useCallback(
    async (
      action: 'undo' | 'redo' | 'cut' | 'copy' | 'paste' | 'selectAll',
    ) => {
      ensureEditorVisible();
      // Espera a textarea existir caso a vista estivesse só no preview.
      await new Promise((r) => setTimeout(r, 0));
      const ta = activeTextarea();
      if (!ta) return;
      ta.focus();

      if (action === 'selectAll') {
        ta.select();
        return;
      }
      if (action === 'paste') {
        // execCommand('paste') é bloqueado na maioria dos navegadores.
        try {
          const text = await navigator.clipboard.readText();
          const start = ta.selectionStart;
          const end = ta.selectionEnd;
          setCurrentContent(
            currentContent.substring(0, start) +
              text +
              currentContent.substring(end),
          );
          setTimeout(() => {
            ta.focus();
            ta.setSelectionRange(start + text.length, start + text.length);
          }, 0);
          return;
        } catch {
          window.alert(
            'O navegador não permitiu colar pelo menu. Use Ctrl+V no editor.',
          );
          return;
        }
      }
      if (action === 'copy' || action === 'cut') {
        const selected = ta.value.substring(ta.selectionStart, ta.selectionEnd);
        if (!selected) return;
        try {
          await navigator.clipboard.writeText(selected);
          if (action === 'cut') {
            const start = ta.selectionStart;
            setCurrentContent(
              currentContent.substring(0, start) +
                currentContent.substring(ta.selectionEnd),
            );
            setTimeout(() => {
              ta.focus();
              ta.setSelectionRange(start, start);
            }, 0);
          }
          return;
        } catch {
          // Fallback abaixo.
        }
      }
      document.execCommand(action);
    },
    [activeTextarea, currentContent, ensureEditorVisible, setCurrentContent],
  );

  const handleFind = useCallback(async () => {
    const term = window.prompt('Buscar no documento:');
    if (!term) return;
    ensureEditorVisible();
    await new Promise((r) => setTimeout(r, 0));
    const ta = activeTextarea();
    if (!ta) return;
    const from = ta.selectionEnd || 0;
    let index = currentContent.indexOf(term, from);
    if (index === -1) index = currentContent.indexOf(term);
    if (index === -1) {
      window.alert(`"${term}" não foi encontrado.`);
      return;
    }
    ta.focus();
    ta.setSelectionRange(index, index + term.length);
    // Rola até a seleção (aproximação por altura de linha).
    const line = currentContent.substring(0, index).split('\n').length - 1;
    ta.scrollTop = Math.max(0, line * 21 - ta.clientHeight / 2);
  }, [activeTextarea, currentContent, ensureEditorVisible]);

  /* Desktop (Tauri): arquivo da associação/duplo clique, segunda
     instância e arrastar-e-soltar chegam por aqui. */
  useEffect(() => {
    if (!isTauri()) return;
    let cancelled = false;
    let unlisten: (() => void) | undefined;

    const openPath = async (path: string) => {
      if (!confirmDiscard()) return;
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
  }, [confirmDiscard, loadNativeDocument]);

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
      } else if (key === 'p') {
        e.preventDefault();
        handleExportPdf();
      } else if (key === 'f') {
        e.preventDefault();
        void handleFind();
      } else if (key === 'b' && editorMode === 'markdown') {
        e.preventDefault();
        mdInsertText('**', '**');
      } else if (key === 'i' && editorMode === 'markdown') {
        e.preventDefault();
        mdInsertText('*', '*');
      }
      // Ctrl+N e Ctrl+W pertencem ao navegador e não podem ser
      // interceptados de forma confiável; por isso não são anunciados.
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editorMode, handleExportPdf, handleFind, handleOpen, handleSave, handleSaveAs, mdInsertText]);

  const menus: MenuDef[] = [
    {
      label: 'Arquivo',
      items: [
        { label: 'Novo', onSelect: handleNew },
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
          label: `Exportar .${extensionFor(editorMode)}`,
          onSelect: handleExport,
        },
        { label: 'Gerar PDF...', shortcut: 'Ctrl+P', onSelect: handleExportPdf },
        {
          label: 'Cabeçalho e rodapé...',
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
      ],
    },
    {
      label: 'Exibir',
      items: [
        {
          label: 'Editor',
          checked: viewMode === 'editor',
          onSelect: () => setViewMode('editor'),
        },
        {
          label: 'Dividido',
          checked: viewMode === 'split',
          onSelect: () => setViewMode('split'),
        },
        {
          label: 'Preview',
          checked: viewMode === 'preview',
          onSelect: () => setViewMode('preview'),
        },
        { separator: true },
        {
          label: 'Markdown',
          checked: editorMode === 'markdown',
          onSelect: () => setEditorMode('markdown'),
        },
        {
          label: 'LaTeX',
          checked: editorMode === 'latex',
          onSelect: () => setEditorMode('latex'),
        },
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

  const currentLineCount = editorMode === 'markdown' ? lineCount : latexLineCount;
  const currentCharCount = editorMode === 'markdown' ? charCount : latexCharCount;
  const currentWordCount =
    editorMode === 'markdown'
      ? wordCount
      : latexContent.trim()
        ? latexContent.trim().split(/\s+/).length
        : 0;

  /* Cabeçalho/rodapé do PDF */
  const hfVariables = buildVariables(
    fileName,
    editorMode === 'markdown' ? 'Markdown' : 'LaTeX',
  );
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

  return (
    <>
    <div className="app-shell h-screen flex flex-col bg-gray-50 dark:bg-[#121218]">
      <input
        ref={fileInputRef}
        type="file"
        accept=".md,.markdown,.tex,.txt"
        className="hidden"
        onChange={onFileInputChange}
        aria-hidden="true"
        tabIndex={-1}
      />

      {/* Cabeçalho */}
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
              onClick={() => setEditorMode('markdown')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                editorMode === 'markdown'
                  ? 'bg-gradient-to-br from-[#00c8e0] to-[#a855f7] text-[#0a0a0f] font-semibold shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <FileText size={14} />
              Markdown
            </button>
            <button
              onClick={() => setEditorMode('latex')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                editorMode === 'latex'
                  ? 'bg-gradient-to-br from-[#00c8e0] to-[#a855f7] text-[#0a0a0f] font-semibold shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Sigma size={14} />
              LaTeX
            </button>
          </div>

          <div className="flex items-center gap-1 bg-gray-100 dark:bg-[#23232e] rounded-xl p-1">
            <button
              onClick={() => setViewMode('editor')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'editor'
                  ? 'bg-white dark:bg-[#2e2e3c] text-cyan-600 dark:text-cyan-300 shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Edit3 size={14} />
              Editor
            </button>
            <button
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'split'
                  ? 'bg-white dark:bg-[#2e2e3c] text-cyan-600 dark:text-cyan-300 shadow-sm'
                  : 'text-gray-500 dark:text-[#8a8a9e] hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Columns size={14} />
              Dividido
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'preview'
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

      {viewMode !== 'preview' && editorMode === 'markdown' && (
        <div className="print:hidden">
          <Toolbar insertText={mdInsertText} insertLine={mdInsertLine} />
        </div>
      )}
      {viewMode !== 'preview' && editorMode === 'latex' && (
        <div className="print:hidden">
          <LatexToolbar insertText={latexInsertText} wrapSelection={latexWrapSelection} />
        </div>
      )}

      <main className="flex-1 flex overflow-hidden bg-gray-50 dark:bg-[#121218]">
        {viewMode !== 'preview' && (
          <div
            className={`flex-1 border-r border-gray-200 dark:border-[#2a2a36] bg-white dark:bg-[#1a1a22] print:hidden ${viewMode === 'editor' ? 'w-full' : 'w-1/2'}`}
          >
            {editorMode === 'markdown' ? (
              <Editor content={mdContent} onChange={setMdContent} />
            ) : (
              <LatexEditor content={latexContent} onChange={setLatexContent} />
            )}
          </div>
        )}

        {viewMode !== 'editor' && (
          <div
            className={`flex-1 bg-white dark:bg-[#1a1a22] ${
              viewMode === 'preview' ? 'w-full' : 'w-1/2'
            }`}
          >
            {editorMode === 'markdown' ? (
              <Preview content={mdContent} />
            ) : (
              <LatexPreview content={latexContent} />
            )}
          </div>
        )}
      </main>

      <div className="print:hidden">
        <StatusBar
          wordCount={currentWordCount}
          charCount={currentCharCount}
          lineCount={currentLineCount}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode(!darkMode)}
          onExport={handleExport}
          fileName={fileName}
          isDirty={isDirty}
          editorMode={editorMode}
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
                  ['Ctrl+O', 'Abrir documento'],
                  ['Ctrl+S', 'Salvar'],
                  ['Ctrl+Shift+S', 'Salvar como'],
                  ['Ctrl+P', 'Gerar PDF'],
                  ['Ctrl+F', 'Buscar no documento'],
                  ['Ctrl+B / Ctrl+I', 'Negrito / itálico (Markdown)'],
                  ['Ctrl+Z / Ctrl+Y', 'Desfazer / refazer'],
                  ['Ctrl+X / C / V', 'Recortar / copiar / colar'],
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
                  — editor de Markdown e LaTeX com preview em tempo real.
                </p>
                <p>
                  Abra, edite e salve documentos .md e .tex, com salvamento
                  automático no navegador e instalação como aplicativo (PWA)
                  para usar como um programa comum, inclusive offline.
                </p>
                <p className="text-xs text-gray-400">Versão 0.4.0</p>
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
            // Espera o modal sair da tela antes de abrir a impressão.
            setTimeout(handleExportPdf, 50);
          }}
        />
      </Suspense>
    )}
    </div>

    {/* Área de impressão (Gerar PDF): só o documento, estilo Notion.
        Escondida na tela; na impressão, toda a interface some.
        Cabeçalho/rodapé repetem em todas as páginas via thead/tfoot
        de uma tabela de layout (reserva espaço, sem sobrepor o texto);
        a numeração usa a margin box do @page (counter page/pages). */}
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
                  mode={editorMode}
                  content={currentContent}
                  className="notion-document"
                />
              </td>
            </tr>
          </tbody>
        </table>
      ) : (
        <DocumentContent
          mode={editorMode}
          content={currentContent}
          className="notion-document"
        />
      )}
    </div>
    </>
  );
}

export default App;

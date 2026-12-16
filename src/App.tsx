import { useState, useCallback, useEffect } from 'react';
import {
  PenTool,
  Columns,
  Eye,
  Edit3,
  FileText,
  Sigma,
} from 'lucide-react';
import { Editor } from './components/Editor';
import { Preview } from './components/Preview';
import { Toolbar } from './components/Toolbar';
import { StatusBar } from './components/StatusBar';
import { LatexEditor } from './components/LatexEditor';
import { LatexPreview } from './components/LatexPreview';
import { LatexToolbar } from './components/LatexToolbar';
import { useMarkdown } from './hooks/useMarkdown';
import { useLatex } from './hooks/useLatex';
import 'katex/dist/katex.min.css';

type ViewMode = 'split' | 'editor' | 'preview';
type EditorMode = 'markdown' | 'latex';

function App() {
  const {
    content: mdContent,
    setContent: setMdContent,
    insertText: mdInsertText,
    insertLine: mdInsertLine,
    wordCount,
    charCount,
    lineCount,
  } = useMarkdown();

  const {
    content: latexContent,
    setContent: setLatexContent,
    insertText: latexInsertText,
    wrapSelection: latexWrapSelection,
    lineCount: latexLineCount,
    charCount: latexCharCount,
  } = useLatex();

  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [editorMode, setEditorMode] = useState<EditorMode>('markdown');
  const [darkMode, setDarkMode] = useState(false);

  // Apply dark mode to document
  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const handleExport = useCallback(() => {
    const content = editorMode === 'markdown' ? mdContent : latexContent;
    const ext = editorMode === 'markdown' ? 'md' : 'tex';
    const mimeType = editorMode === 'markdown' ? 'text/markdown' : 'text/plain';
    
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `documento.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [editorMode, mdContent, latexContent]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (editorMode === 'markdown') {
          switch (e.key) {
            case 'b':
              e.preventDefault();
              mdInsertText('**', '**');
              break;
            case 'i':
              e.preventDefault();
              mdInsertText('*', '*');
              break;
            case 's':
              e.preventDefault();
              handleExport();
              break;
          }
        } else {
          if (e.key === 's') {
            e.preventDefault();
            handleExport();
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editorMode, mdInsertText, handleExport]);

  const currentLineCount = editorMode === 'markdown' ? lineCount : latexLineCount;
  const currentCharCount = editorMode === 'markdown' ? charCount : latexCharCount;
  const currentWordCount = editorMode === 'markdown' ? wordCount : latexContent.trim().split(/\s+/).length;

  return (
    <div className="h-screen flex flex-col bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl shadow-lg shadow-indigo-200 dark:shadow-indigo-900/50">
            <PenTool size={18} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-800 dark:text-gray-100">Editor Pro</h1>
            <p className="text-xs text-gray-400 dark:text-gray-500">Markdown & LaTeX com preview em tempo real</p>
          </div>
        </div>

        {/* Editor Mode Toggle */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700 rounded-xl p-1">
            <button
              onClick={() => setEditorMode('markdown')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                editorMode === 'markdown'
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <FileText size={14} />
              Markdown
            </button>
            <button
              onClick={() => setEditorMode('latex')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                editorMode === 'latex'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Sigma size={14} />
              LaTeX
            </button>
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-700 rounded-xl p-1">
            <button
              onClick={() => setViewMode('editor')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'editor'
                  ? 'bg-white dark:bg-gray-600 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Edit3 size={14} />
              Editor
            </button>
            <button
              onClick={() => setViewMode('split')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'split'
                  ? 'bg-white dark:bg-gray-600 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Columns size={14} />
              Dividido
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                viewMode === 'preview'
                  ? 'bg-white dark:bg-gray-600 text-indigo-600 dark:text-indigo-300 shadow-sm'
                  : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
              }`}
            >
              <Eye size={14} />
              Preview
            </button>
          </div>
        </div>
      </header>

      {/* Toolbar */}
      {viewMode !== 'preview' && editorMode === 'markdown' && (
        <Toolbar insertText={mdInsertText} insertLine={mdInsertLine} />
      )}
      {viewMode !== 'preview' && editorMode === 'latex' && (
        <LatexToolbar insertText={latexInsertText} wrapSelection={latexWrapSelection} />
      )}

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden bg-gray-50 dark:bg-gray-900">
        {/* Editor Panel */}
        {viewMode !== 'preview' && (
          <div className={`flex-1 border-r border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 ${viewMode === 'editor' ? 'w-full' : 'w-1/2'}`}>
            {editorMode === 'markdown' ? (
              <Editor content={mdContent} onChange={setMdContent} />
            ) : (
              <LatexEditor content={latexContent} onChange={setLatexContent} />
            )}
          </div>
        )}

        {/* Preview Panel */}
        {viewMode !== 'editor' && (
          <div className={`flex-1 bg-white dark:bg-gray-800 ${viewMode === 'preview' ? 'w-full' : 'w-1/2'}`}>
            {editorMode === 'markdown' ? (
              <Preview content={mdContent} />
            ) : (
              <LatexPreview content={latexContent} />
            )}
          </div>
        )}
      </main>

      {/* Status Bar */}
      <StatusBar
        wordCount={currentWordCount}
        charCount={currentCharCount}
        lineCount={currentLineCount}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        onExport={handleExport}
      />
    </div>
  );
}

export default App;

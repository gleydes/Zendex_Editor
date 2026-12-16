import { useState, useCallback, useEffect } from 'react';
import { PenTool, Columns, Eye, Edit3 } from 'lucide-react';
import { Editor } from './components/Editor';
import { Preview } from './components/Preview';
import { Toolbar } from './components/Toolbar';
import { StatusBar } from './components/StatusBar';
import { useMarkdown } from './hooks/useMarkdown';

type ViewMode = 'split' | 'editor' | 'preview';

function App() {
  const { content, setContent, insertText, insertLine, wordCount, charCount, lineCount } = useMarkdown();
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [darkMode, setDarkMode] = useState(false);

  const handleExport = useCallback(() => {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'documento.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [content]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'b':
            e.preventDefault();
            insertText('**', '**');
            break;
          case 'i':
            e.preventDefault();
            insertText('*', '*');
            break;
          case 's':
            e.preventDefault();
            handleExport();
            break;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [insertText, handleExport]);

  return (
    <div className={`h-screen flex flex-col ${darkMode ? 'dark' : ''}`}>
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 bg-white border-b border-gray-100 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-9 h-9 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl shadow-lg shadow-indigo-200">
            <PenTool size={18} className="text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-gray-800">Markdown Editor</h1>
            <p className="text-xs text-gray-400">Editor de texto com preview em tempo real</p>
          </div>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-1 bg-gray-100 rounded-xl p-1">
          <button
            onClick={() => setViewMode('editor')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              viewMode === 'editor'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Edit3 size={14} />
            Editor
          </button>
          <button
            onClick={() => setViewMode('split')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              viewMode === 'split'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Columns size={14} />
            Dividido
          </button>
          <button
            onClick={() => setViewMode('preview')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              viewMode === 'preview'
                ? 'bg-white text-indigo-600 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Eye size={14} />
            Preview
          </button>
        </div>
      </header>

      {/* Toolbar */}
      {viewMode !== 'preview' && <Toolbar insertText={insertText} insertLine={insertLine} />}

      {/* Main Content */}
      <main className="flex-1 flex overflow-hidden bg-gray-50">
        {/* Editor Panel */}
        {viewMode !== 'preview' && (
          <div className={`flex-1 border-r border-gray-200 bg-white ${viewMode === 'editor' ? 'w-full' : 'w-1/2'}`}>
            <Editor content={content} onChange={setContent} />
          </div>
        )}

        {/* Preview Panel */}
        {viewMode !== 'editor' && (
          <div className={`flex-1 bg-white ${viewMode === 'preview' ? 'w-full' : 'w-1/2'}`}>
            <Preview content={content} />
          </div>
        )}
      </main>

      {/* Status Bar */}
      <StatusBar
        wordCount={wordCount}
        charCount={charCount}
        lineCount={lineCount}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode(!darkMode)}
        onExport={handleExport}
      />
    </div>
  );
}

export default App;

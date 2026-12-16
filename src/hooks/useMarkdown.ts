import { useState, useCallback } from 'react';

const DEFAULT_CONTENT = `# Bem-vindo ao Editor Markdown ✨

Este é um **editor de texto Markdown** completo com preview em tempo real.

## Funcionalidades

- ✅ Preview em tempo real
- ✅ Barra de ferramentas com formatação
- ✅ Exportar como arquivo .md
- ✅ Contador de palavras e caracteres
- ✅ Design responsivo
- ✅ Suporte a sintaxe completa do Markdown

## Exemplos de Formatação

### Texto
Você pode usar **negrito**, *itálico*, e ~~tachado~~.

### Código
\`\`\`javascript
function hello() {
  console.log("Olá, mundo!");
}
\`\`\`

### Listas
1. Primeiro item
2. Segundo item
3. Terceiro item

### Citação
> "A simplicidade é a sofisticação máxima." - Leonardo da Vinci

### Links e Imagens
[Visite o GitHub](https://github.com)

### Tabela
| Recurso | Descrição |
|---------|-----------|
| Editor | Área de edição com syntax highlighting |
| Preview | Renderização em tempo real |
| Toolbar | Botões de formatação rápida |

### Tarefa
- [x] Criar editor
- [x] Adicionar preview
- [ ] Adicionar mais funcionalidades

---

Comece a editar para ver as mudanças no preview! 🚀
`;

export function useMarkdown(initialContent?: string) {
  const [content, setContent] = useState(initialContent ?? DEFAULT_CONTENT);

  const insertText = useCallback((before: string, after: string = '') => {
    const textarea = document.getElementById('markdown-editor') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selectedText = content.substring(start, end);
    const newText = content.substring(0, start) + before + selectedText + after + content.substring(end);
    
    setContent(newText);
    
    // Restore cursor position
    setTimeout(() => {
      textarea.focus();
      const newCursorPos = start + before.length + selectedText.length;
      textarea.setSelectionRange(newCursorPos, newCursorPos);
    }, 0);
  }, [content]);

  const insertLine = useCallback((prefix: string) => {
    const textarea = document.getElementById('markdown-editor') as HTMLTextAreaElement;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const lineStart = content.lastIndexOf('\n', start - 1) + 1;
    const newText = content.substring(0, lineStart) + prefix + content.substring(lineStart);
    
    setContent(newText);
    
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + prefix.length, start + prefix.length);
    }, 0);
  }, [content]);

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0;
  const charCount = content.length;
  const lineCount = content.split('\n').length;

  return {
    content,
    setContent,
    insertText,
    insertLine,
    wordCount,
    charCount,
    lineCount,
  };
}

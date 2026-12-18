import { useEffect, useRef } from 'react';
import { basicSetup } from 'codemirror';
import {
  Annotation,
  Compartment,
  EditorState,
  type Extension,
} from '@codemirror/state';
import { EditorView, keymap, placeholder } from '@codemirror/view';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { indentWithTab } from '@codemirror/commands';
import { languageById, type LanguageId } from '../lib/languages';
import { languagePalette } from '../lib/languageColors';
import { DEFAULT_FONT_SIZE } from '../lib/zoom';
import { createEditorHandle, type EditorHandle } from '../lib/editorCommands';

/**
 * Editor CodeMirror 6 (Fase 2), no lugar do textarea puro.
 *
 * - basicSetup traz linhas numeradas, dobra de código, parênteses
 *   correspondentes/fechamento automático, histórico, busca/
 *   substituição e seleção múltipla.
 * - Linguagem, tema e quebra de linha são compartimentos reconfiguráveis
 *   sem recriar o editor (histórico e cursor sobrevivem à troca).
 * - O suporte de sintaxe de cada linguagem chega por dynamic import
 *   (ver lib/languages.ts): só a linguagem aberta entra na sessão.
 * - `documentKey` muda ao abrir/novo/trocar de slot: recria o estado e
 *   zera o histórico, para Ctrl+Z não voltar ao documento anterior.
 */

// Marca transações vindas de fora (abrir arquivo) para não disparar
// onChange nem marcar o documento como alterado.
const externalChange = Annotation.define<boolean>();

export interface CursorPosition {
  line: number;
  column: number;
}

interface CodeEditorProps {
  value: string;
  language: LanguageId;
  darkMode: boolean;
  documentKey: string | number;
  ariaLabel: string;
  placeholderText?: string;
  onChange: (value: string) => void;
  onReady?: (handle: EditorHandle | null) => void;
  onScrollRatio?: (ratio: number) => void;
  onCursorChange?: (position: CursorPosition) => void;
  /** Tamanho da fonte do editor (zoom, Fase 3). */
  fontSize?: number;
  /** Ctrl+roda sobre o editor: deltaY do evento wheel. */
  onZoomWheel?: (deltaY: number, deltaMode: number) => void;
  /** Arquivos colados/arrastados (imagem embutida ou abrir documento). */
  onFiles?: (files: File[]) => void;
}

function zendexTheme(
  dark: boolean,
  language: LanguageId,
  fontSize: number,
): Extension {
  const palette = languagePalette(language, dark);
  const theme = EditorView.theme(
    {
      '&': {
        height: '100%',
        fontSize: `${fontSize}px`,
        backgroundColor: dark ? '#1a1a22' : '#ffffff',
        color: dark ? '#e8e8f0' : '#1f2937',
      },
      '.cm-scroller': {
        fontFamily:
          '"JetBrains Mono", ui-monospace, "Cascadia Code", Consolas, monospace',
        lineHeight: '1.65',
        overflow: 'auto',
      },
      '.cm-content': {
        caretColor: palette.accent,
        padding: '16px 0 40vh 0',
      },
      '.cm-line': { padding: '0 16px 0 8px' },
      '.cm-gutters': {
        backgroundColor: dark ? '#15151d' : '#f8fafc',
        color: dark ? '#5c5c72' : '#94a3b8',
        borderRight: `1px solid ${dark ? '#2a2a36' : '#e5e7eb'}`,
      },
      '.cm-activeLine': {
        backgroundColor: dark ? 'rgba(168, 85, 247, 0.07)' : 'rgba(0, 200, 224, 0.06)',
      },
      '.cm-activeLineGutter': {
        backgroundColor: dark ? 'rgba(0, 240, 255, 0.08)' : 'rgba(0, 200, 224, 0.1)',
        color: palette.accent,
      },
      '&.cm-focused .cm-cursor': { borderLeftColor: palette.accent },
      '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection':
        {
          backgroundColor: dark
            ? 'rgba(0, 240, 255, 0.22)'
            : 'rgba(0, 200, 224, 0.22)',
        },
      '.cm-matchingBracket': {
        backgroundColor: dark ? 'rgba(168, 85, 247, 0.35)' : 'rgba(168, 85, 247, 0.2)',
        outline: '1px solid rgba(168, 85, 247, 0.6)',
      },
      '.cm-searchMatch': {
        backgroundColor: dark ? 'rgba(0, 240, 255, 0.25)' : 'rgba(0, 200, 224, 0.25)',
      },
      '.cm-searchMatch-selected': {
        backgroundColor: 'rgba(168, 85, 247, 0.45)',
      },
      '.cm-panels': {
        backgroundColor: dark ? '#15151d' : '#f8fafc',
        color: dark ? '#e8e8f0' : '#1f2937',
        borderTop: `1px solid ${dark ? '#2a2a36' : '#e5e7eb'}`,
        fontFamily: '"Inter", -apple-system, "Segoe UI", Roboto, sans-serif',
        fontSize: '13px',
      },
      '.cm-panels input, .cm-panels button': {
        backgroundColor: dark ? '#23232e' : '#ffffff',
        color: dark ? '#e8e8f0' : '#1f2937',
        border: `1px solid ${dark ? '#343444' : '#d1d5db'}`,
        borderRadius: '6px',
        padding: '2px 8px',
      },
      '.cm-foldPlaceholder': {
        backgroundColor: dark ? '#23232e' : '#eef2ff',
        color: dark ? '#00f0ff' : '#7c3aed',
        border: 'none',
        borderRadius: '4px',
        padding: '0 6px',
      },
      '.cm-tooltip': {
        backgroundColor: dark ? '#1a1a22' : '#ffffff',
        color: dark ? '#e8e8f0' : '#1f2937',
        border: `1px solid ${dark ? '#343444' : '#e5e7eb'}`,
      },
    },
    { dark },
  );

  const highlight = HighlightStyle.define([
    {
      tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword],
      color: palette.keyword,
    },
    {
      tag: [tags.string, tags.special(tags.string), tags.regexp],
      color: palette.string,
    },
    {
      tag: [tags.number, tags.bool, tags.null, tags.atom],
      color: palette.number,
    },
    {
      tag: [tags.comment, tags.lineComment, tags.blockComment],
      color: palette.comment,
      fontStyle: 'italic',
    },
    {
      tag: [
        tags.function(tags.variableName),
        tags.function(tags.propertyName),
        tags.macroName,
      ],
      color: palette.function,
    },
    {
      tag: [tags.typeName, tags.className, tags.namespace],
      color: palette.type,
    },
    {
      tag: [tags.tagName, tags.angleBracket],
      color: palette.tag,
    },
    {
      tag: [tags.attributeName, tags.propertyName],
      color: palette.attribute,
    },
    {
      tag: [tags.heading, tags.strong],
      color: palette.heading,
      fontWeight: '700',
    },
    { tag: tags.emphasis, fontStyle: 'italic' },
    {
      tag: [tags.link, tags.url],
      color: palette.link,
      textDecoration: 'underline',
    },
    {
      tag: [tags.meta, tags.processingInstruction, tags.escape],
      color: palette.meta,
    },
    { tag: tags.invalid, color: '#f87171' },
  ]);

  return [theme, syntaxHighlighting(highlight)];
}

export function CodeEditor({
  value,
  language,
  darkMode,
  documentKey,
  ariaLabel,
  placeholderText,
  onChange,
  onReady,
  onScrollRatio,
  onCursorChange,
  fontSize = DEFAULT_FONT_SIZE,
  onZoomWheel,
  onFiles,
}: CodeEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const languageCompartment = useRef(new Compartment());
  const themeCompartment = useRef(new Compartment());
  const wrapCompartment = useRef(new Compartment());
  // Callbacks sempre atuais sem recriar o editor.
  const callbacksRef = useRef({ onChange, onScrollRatio, onCursorChange, onZoomWheel, onFiles });
  const initialRef = useRef({ value, language, darkMode, placeholderText, fontSize });
  useEffect(() => {
    callbacksRef.current = { onChange, onScrollRatio, onCursorChange, onZoomWheel, onFiles };
    initialRef.current = { value, language, darkMode, placeholderText, fontSize };
  });

  // Criação/recriação do editor (documento novo = histórico zerado).
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const initial = initialRef.current;
    const def = languageById(initial.language);

    const view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: initial.value,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab]),
          languageCompartment.current.of([]),
          themeCompartment.current.of(
            zendexTheme(initial.darkMode, initial.language, initial.fontSize),
          ),
          wrapCompartment.current.of(
            def.lineWrapping ? EditorView.lineWrapping : [],
          ),
          EditorState.tabSize.of(2),
          EditorState.phrases.of({
            Find: 'Buscar',
            Replace: 'Substituir',
            next: 'próximo',
            previous: 'anterior',
            all: 'todos',
            'match case': 'diferenciar maiúsculas',
            regexp: 'regex',
            'by word': 'palavra inteira',
            replace: 'substituir',
            'replace all': 'substituir todos',
            close: 'fechar',
            'Go to line': 'Ir para a linha',
            go: 'ir',
          }),
          EditorView.contentAttributes.of({
            'aria-label': ariaLabel,
            spellcheck: 'false',
          }),
          ...(initial.placeholderText
            ? [placeholder(initial.placeholderText)]
            : []),
          EditorView.updateListener.of((update) => {
            const isExternal = update.transactions.some((transaction) =>
              transaction.annotation(externalChange),
            );
            if (update.docChanged && !isExternal) {
              callbacksRef.current.onChange(update.state.doc.toString());
            }
            if (update.selectionSet || update.docChanged) {
              const head = update.state.selection.main.head;
              const line = update.state.doc.lineAt(head);
              callbacksRef.current.onCursorChange?.({
                line: line.number,
                column: head - line.from + 1,
              });
            }
          }),
          EditorView.domEventHandlers({
            // Ctrl+roda: zoom da fonte, sem rolar o documento nem
            // disparar a rolagem sincronizada.
            wheel: (event) => {
              if (!event.ctrlKey && !event.metaKey) return false;
              event.preventDefault();
              callbacksRef.current.onZoomWheel?.(event.deltaY, event.deltaMode);
              return true;
            },
            paste: (event) => {
              const files = Array.from(event.clipboardData?.files ?? []);
              if (files.length === 0) return false;
              event.preventDefault();
              callbacksRef.current.onFiles?.(files);
              return true;
            },
            drop: (event) => {
              const files = Array.from(event.dataTransfer?.files ?? []);
              if (files.length === 0) return false;
              event.preventDefault();
              callbacksRef.current.onFiles?.(files);
              return true;
            },
            scroll: (_event, editorView) => {
              const el = editorView.scrollDOM;
              const max = el.scrollHeight - el.clientHeight;
              callbacksRef.current.onScrollRatio?.(
                max > 0 ? el.scrollTop / max : 0,
              );
              return false;
            },
          }),
        ],
      }),
    });
    viewRef.current = view;
    onReady?.(createEditorHandle(view));

    return () => {
      onReady?.(null);
      view.destroy();
      viewRef.current = null;
    };
    // ariaLabel/onReady estáveis o bastante; recriar só por documento.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentKey]);

  // Conteúdo externo (abrir arquivo no mesmo slot, etc.) sem loop.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const current = view.state.doc.toString();
    if (current !== value) {
      view.dispatch({
        changes: { from: 0, to: current.length, insert: value },
        annotations: externalChange.of(true),
      });
    }
  }, [value]);

  // Linguagem sob demanda.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    let cancelled = false;
    const def = languageById(language);
    view.dispatch({
      effects: wrapCompartment.current.reconfigure(
        def.lineWrapping ? EditorView.lineWrapping : [],
      ),
    });
    def
      .load()
      .then((extension) => {
        if (cancelled || viewRef.current !== view) return;
        view.dispatch({
          effects: languageCompartment.current.reconfigure(extension),
        });
      })
      .catch(() => {
        // Sem o chunk, o editor segue como texto puro.
      });
    return () => {
      cancelled = true;
    };
  }, [language, documentKey]);

  // Tema claro/escuro + cores da linguagem + zoom: recolore na hora
  // ao trocar de linguagem, sem recriar o editor.
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.current.reconfigure(
        zendexTheme(darkMode, language, fontSize),
      ),
    });
  }, [darkMode, language, fontSize, documentKey]);

  return (
    <div
      ref={hostRef}
      className="zendex-code-editor h-full min-h-0"
      data-language={language}
    />
  );
}

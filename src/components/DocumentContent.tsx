import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  hasCodeFence,
  hasMath,
  renderDocument,
  type CodeHighlighter,
  type DocumentMode,
  type KatexLike,
} from '../lib/renderDocument';

/**
 * Conteúdo renderizado do documento (Markdown ou LaTeX), sem nenhum
 * elemento de interface. É usado pelo preview de tela e pela área de
 * impressão (Exportar PDF), para os dois mostrarem exatamente o mesmo
 * documento.
 *
 * O HTML vem sanitizado de renderDocument (DOMPurify). O KaTeX (JS +
 * CSS + fontes) só é carregado quando o documento tem fórmula.
 */

export type { DocumentMode };

interface DocumentContentProps {
  mode: DocumentMode;
  content: string;
  className?: string;
  scrollRef?: RefObject<HTMLDivElement | null>;
  onScrollRatio?: (ratio: number) => void;
  /** Zoom do preview em px (Ctrl+roda sobre o painel). */
  fontSize?: number;
  onZoomWheel?: (deltaY: number, deltaMode: number) => void;
}

// Cache do módulo entre instâncias (preview e área de impressão).
let katexPromise: Promise<KatexLike> | null = null;

export function loadKatex(): Promise<KatexLike> {
  katexPromise ??= Promise.all([
    import('katex'),
    import('katex/dist/katex.min.css'),
  ]).then(([katexModule]) => katexModule.default as KatexLike);
  return katexPromise;
}

// Highlight de blocos de código: conjunto "common" do highlight.js,
// também sob demanda e só quando há bloco cercado no Markdown.
let highlighterPromise: Promise<CodeHighlighter> | null = null;

export function loadHighlighter(): Promise<CodeHighlighter> {
  highlighterPromise ??= import('highlight.js/lib/common').then(
    (module) => module.default as unknown as CodeHighlighter,
  );
  return highlighterPromise;
}

export function DocumentContent({
  mode,
  content,
  className,
  scrollRef,
  onScrollRatio,
  fontSize,
  onZoomWheel,
}: DocumentContentProps) {
  const innerRef = useRef<HTMLDivElement>(null);
  const ref = scrollRef ?? innerRef;
  const [katex, setKatex] = useState<KatexLike | null>(null);
  const [highlighter, setHighlighter] = useState<CodeHighlighter | null>(
    null,
  );

  const needsKatex = hasMath(mode, content);

  useEffect(() => {
    if (!needsKatex || katex) return;
    let cancelled = false;
    loadKatex()
      .then((loaded) => {
        if (!cancelled) setKatex(loaded);
      })
      .catch(() => {
        // Sem o chunk, as fórmulas seguem como texto-fonte.
        katexPromise = null;
      });
    return () => {
      cancelled = true;
    };
  }, [needsKatex, katex]);

  const needsHighlighter = mode === 'markdown' && hasCodeFence(content);

  useEffect(() => {
    if (!needsHighlighter || highlighter) return;
    let cancelled = false;
    loadHighlighter()
      .then((loaded) => {
        if (!cancelled) setHighlighter(loaded);
      })
      .catch(() => {
        highlighterPromise = null;
      });
    return () => {
      cancelled = true;
    };
  }, [needsHighlighter, highlighter]);

  // Ctrl+roda: zoom do preview sem rolar (listener não-passivo para
  // poder preventDefault; o onWheel do React é passivo no Chrome).
  const zoomWheelRef = useRef(onZoomWheel);
  useEffect(() => {
    zoomWheelRef.current = onZoomWheel;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoomWheelRef.current?.(event.deltaY, event.deltaMode);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref]);

  const html = useMemo(
    () => renderDocument(mode, content, katex, highlighter),
    [mode, content, katex, highlighter],
  );

  // Imagens que falham ao carregar (ex.: ![img](/capa.png) sem o arquivo)
  // somem em vez de deixar o ícone de imagem quebrada — na tela e no PDF.
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const hide = (img: HTMLImageElement) => {
      img.style.display = 'none';
      const parent = img.parentElement;
      if (
        parent &&
        parent.tagName === 'P' &&
        !parent.textContent?.trim() &&
        parent.querySelectorAll('img').length === 1
      ) {
        parent.style.display = 'none';
      }
    };
    const imgs = Array.from(root.querySelectorAll('img'));
    const onError = (e: Event) => hide(e.currentTarget as HTMLImageElement);
    imgs.forEach((img) => {
      if (img.complete && img.naturalWidth === 0) hide(img);
      else img.addEventListener('error', onError);
    });
    return () => imgs.forEach((img) => img.removeEventListener('error', onError));
  }, [html, ref]);

  return (
    <div
      ref={ref}
      className={className}
      style={fontSize ? { fontSize: `${fontSize}px` } : undefined}
      onScroll={(event) => {
        if (!onScrollRatio) return;
        const el = event.currentTarget;
        const max = el.scrollHeight - el.clientHeight;
        onScrollRatio(max > 0 ? el.scrollTop / max : 0);
      }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  hasMath,
  renderDocument,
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
}

// Cache do módulo entre instâncias (preview e área de impressão).
let katexPromise: Promise<KatexLike> | null = null;

function loadKatex(): Promise<KatexLike> {
  katexPromise ??= Promise.all([
    import('katex'),
    import('katex/dist/katex.min.css'),
  ]).then(([katexModule]) => katexModule.default as KatexLike);
  return katexPromise;
}

export function DocumentContent({ mode, content, className }: DocumentContentProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [katex, setKatex] = useState<KatexLike | null>(null);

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

  const html = useMemo(
    () => renderDocument(mode, content, katex),
    [mode, content, katex],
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
  }, [html]);

  return (
    <div
      ref={ref}
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

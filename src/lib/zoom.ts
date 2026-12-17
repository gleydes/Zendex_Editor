/**
 * Zoom do editor/preview (Fase 3).
 *
 * Ctrl+roda do mouse sobre um painel ajusta a fonte daquele painel;
 * Ctrl++/Ctrl+-/Ctrl+0 ajustam o editor. Os limites evitam fonte
 * ilegível ou gigante, e o passo de 1px por "clique" da roda é suave
 * sem precisar de muitas voltas.
 */

export const DEFAULT_FONT_SIZE = 14;
export const MIN_FONT_SIZE = 10;
export const MAX_FONT_SIZE = 28;

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return DEFAULT_FONT_SIZE;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size)));
}

/** Novo tamanho a partir da roda do mouse (deltaY do evento wheel). */
export function fontSizeFromWheel(current: number, deltaY: number): number {
  if (deltaY === 0) return clampFontSize(current);
  // Rodas de alta resolução mandam vários eventos pequenos; normalizar
  // pelo sinal com passo proporcional limitado a 2px por evento.
  const step = Math.min(2, Math.max(1, Math.abs(deltaY) / 50));
  return clampFontSize(current + (deltaY < 0 ? step : -step));
}

export function zoomPercent(fontSize: number): number {
  return Math.round((clampFontSize(fontSize) / DEFAULT_FONT_SIZE) * 100);
}

export function sanitizeFontSize(value: unknown): number {
  return typeof value === 'number' ? clampFontSize(value) : DEFAULT_FONT_SIZE;
}

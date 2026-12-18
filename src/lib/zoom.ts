/**
 * Zoom do editor/preview (Fase 3, faixa ampliada para sala de aula).
 *
 * Ctrl+roda do mouse sobre um painel ajusta a fonte daquele painel;
 * Ctrl++/Ctrl+-/Ctrl+0 ajustam o editor. A faixa vai de 50% a 800%
 * do tamanho padrão (14px → 7px a 112px), para projetar código e
 * documentos em sala. Os passos são multiplicativos (~10% por
 * "clique" da roda ou por Ctrl++/Ctrl+-): perto de 100% o ajuste é
 * fino (~1,4px) e em zoom alto cresce junto, chegando aos 800% em
 * cerca de 22 cliques, sem dezenas de voltas.
 */

export const DEFAULT_FONT_SIZE = 14;
export const MIN_FONT_SIZE = DEFAULT_FONT_SIZE / 2; // 50% → 7px
export const MAX_FONT_SIZE = DEFAULT_FONT_SIZE * 8; // 800% → 112px
export const MIN_ZOOM_PERCENT = 50;
export const MAX_ZOOM_PERCENT = 800;

/** Fator de um passo de zoom (roda ou teclado). */
export const ZOOM_STEP_FACTOR = 1.1;

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return DEFAULT_FONT_SIZE;
  const clamped = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, size));
  // Duas casas decimais: acumula os eventos pequenos de rodas de alta
  // resolução/trackpads sem guardar ruído de ponto flutuante.
  return Math.round(clamped * 100) / 100;
}

/** Um passo de zoom para cima (+1) ou para baixo (-1), multiplicativo. */
export function stepFontSize(current: number, direction: 1 | -1): number {
  const base = clampFontSize(current);
  return clampFontSize(
    direction > 0 ? base * ZOOM_STEP_FACTOR : base / ZOOM_STEP_FACTOR,
  );
}

/**
 * Novo tamanho a partir da roda do mouse.
 *
 * `deltaMode` segue o WheelEvent: 0 = pixels, 1 = linhas (Firefox),
 * 2 = páginas. Normaliza tudo para "cliques" de roda (~100px) e
 * limita a 3 cliques por evento, para um giro rápido não pular a
 * faixa inteira de uma vez.
 */
export function fontSizeFromWheel(
  current: number,
  deltaY: number,
  deltaMode = 0,
): number {
  if (deltaY === 0 || !Number.isFinite(deltaY)) return clampFontSize(current);
  const pixels =
    deltaMode === 1 ? deltaY * 33 : deltaMode === 2 ? deltaY * 400 : deltaY;
  const clicks = Math.min(3, Math.max(0.1, Math.abs(pixels) / 100));
  const factor = ZOOM_STEP_FACTOR ** clicks;
  return clampFontSize(deltaY < 0 ? current * factor : current / factor);
}

export function zoomPercent(fontSize: number): number {
  return Math.round((clampFontSize(fontSize) / DEFAULT_FONT_SIZE) * 100);
}

export function sanitizeFontSize(value: unknown): number {
  return typeof value === 'number' ? clampFontSize(value) : DEFAULT_FONT_SIZE;
}

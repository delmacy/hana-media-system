export type HspTransformInput = {
  progressX: number;
  progressY: number;
  imageWidth: number;
  imageHeight: number;
  containerWidth: number;
  containerHeight: number;
  scale: number;
  reducedMotion?: boolean;
};

export type HspTransform = { translateX: number; translateY: number; renderedWidth: number; renderedHeight: number; scale: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const normalizeZero = (value: number) => Object.is(value, -0) ? 0 : value;

/** ENG-002 geometry: clamp both axes and guarantee that the image covers its clip container. */
export function calculateHspTransform(input: HspTransformInput): HspTransform {
  const dimensions = [input.imageWidth, input.imageHeight, input.containerWidth, input.containerHeight, input.scale];
  if (dimensions.some((value) => !Number.isFinite(value) || value <= 0)) {
    throw new RangeError("HSP image/container dimensions and scale must be positive finite numbers.");
  }

  const coverScale = Math.max(input.containerWidth / input.imageWidth, input.containerHeight / input.imageHeight);
  const scale = Math.max(input.scale, coverScale);
  const renderedWidth = input.imageWidth * scale;
  const renderedHeight = input.imageHeight * scale;
  const progressX = input.reducedMotion ? 0.5 : Number.isFinite(input.progressX) ? clamp01(input.progressX) : 0;
  const progressY = input.reducedMotion ? 0.5 : Number.isFinite(input.progressY) ? clamp01(input.progressY) : 0;

  return {
    translateX: normalizeZero(-progressX * Math.max(0, renderedWidth - input.containerWidth)),
    translateY: normalizeZero(-progressY * Math.max(0, renderedHeight - input.containerHeight)),
    renderedWidth,
    renderedHeight,
    scale,
  };
}

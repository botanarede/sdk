/**
 * Image delivery for CMS components (optimized images).
 *
 * Every component image gets explicit `width`/`height` attributes, so the
 * browser reserves its box before the file arrives (no layout shift), plus
 * lazy loading and async decoding, or eager/high priority for the image above
 * the fold.
 *
 * Optimization itself belongs to the host: an app may pass an `ImageLoader`
 * that maps a source URL and a width to an optimizer URL (a framework image
 * endpoint, an image CDN). With a loader the image gets a responsive
 * `srcset`; without one the original URL is used unchanged, so the SDK never
 * assumes a host.
 */

/**
 * Maps an image URL and a target width (CSS pixels) to the URL to fetch, or
 * `null` when the loader does not handle that URL (it is then served as-is).
 */
export type ImageLoader = (src: string, width: number) => string | null;

/**
 * Widths offered in `srcset`. They are the defaults of common optimizers
 * (each one must be accepted by the loader's backend).
 */
export const IMAGE_WIDTHS: readonly number[] = [384, 640, 750, 828, 1080, 1200, 1920];

export interface ImageOptions {
  /** Width of the image box in CSS pixels at its largest rendering. */
  readonly width: number;
  /** Height of the image box; with `width` it gives the reserved aspect ratio. */
  readonly height: number;
  /** `sizes` attribute for the responsive set. Defaults to `100vw`. */
  readonly sizes?: string;
  /** Above-the-fold image: loaded eagerly with high fetch priority. */
  readonly priority?: boolean;
  /** Optional optimizer. Without it the original URL is used. */
  readonly loader?: ImageLoader;
}

export interface ImageAttributes {
  readonly src: string;
  readonly srcSet?: string;
  readonly sizes?: string;
  readonly width: number;
  readonly height: number;
  readonly loading: "eager" | "lazy";
  readonly decoding: "async";
  readonly fetchPriority?: "high";
}

/** Vector and inline images are served as they are. */
function isOptimizable(src: string): boolean {
  if (src.startsWith("data:") || src.startsWith("blob:")) return false;
  const path = src.split(/[?#]/, 1)[0] ?? "";
  return !path.toLowerCase().endsWith(".svg");
}

/** Attributes for an `<img>` element showing `src` in a box of the given size. */
export function imageAttributes(src: string, options: ImageOptions): ImageAttributes {
  const { width, height, loader, priority = false } = options;
  const base = {
    width,
    height,
    loading: priority ? ("eager" as const) : ("lazy" as const),
    decoding: "async" as const,
    ...(priority ? { fetchPriority: "high" as const } : {}),
  };
  if (!loader || !isOptimizable(src)) return { ...base, src };

  // Up to twice the box width covers high-density screens.
  const fitting = IMAGE_WIDTHS.filter((w) => w <= width * 2);
  const widths = fitting.length > 0 ? fitting : [IMAGE_WIDTHS[0] ?? width];
  const fallback = IMAGE_WIDTHS.find((w) => w >= width) ?? widths[widths.length - 1] ?? width;
  const optimized = loader(src, fallback);
  if (optimized === null) return { ...base, src };
  return {
    ...base,
    src: optimized,
    srcSet: widths.map((w) => `${loader(src, w) ?? src} ${w}w`).join(", "),
    sizes: options.sizes ?? "100vw",
  };
}

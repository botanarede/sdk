/** First route segments no page route or locale code may take: they would collide with files of the release. */
export const RESERVED_FIRST_SEGMENTS: readonly string[] = ["api", "404", "index", "robots-txt", "sitemap-xml"];

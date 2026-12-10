/**
 * Synthetic image bytes for upload tests: a valid file signature followed by
 * `seed` filler bytes, so two seeds give two different files of one type.
 * They are not decodable images; the server checks the signature only.
 */
const filler = (seed: number): number[] => [seed & 0xff, (seed >> 8) & 0xff, 0x2a];

export const pngBytes = (seed = 0): Uint8Array => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...filler(seed)]);
export const jpegBytes = (seed = 0): Uint8Array => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...filler(seed)]);
export const webpBytes = (seed = 0): Uint8Array => new Uint8Array([0x52, 0x49, 0x46, 0x46, 0x0a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, ...filler(seed)]);
export const gifBytes = (seed = 0): Uint8Array => new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, ...filler(seed)]);
export const textBytes = (text: string): Uint8Array => new TextEncoder().encode(text);

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

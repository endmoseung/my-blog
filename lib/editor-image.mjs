export const EDITOR_IMAGE_LIMIT = 8 * 1024 * 1024;

/** @param {string} mime @param {Buffer} bytes */
export function editorImageExtension(mime, bytes) {
  switch (mime) {
    case "image/png":
      return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? "png" : undefined;
    case "image/jpeg":
      return bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? "jpg" : undefined;
    case "image/gif": {
      const header = bytes.toString("latin1", 0, 6);
      return header === "GIF87a" || header === "GIF89a" ? "gif" : undefined;
    }
    case "image/webp":
      return bytes.length >= 16 && bytes.toString("latin1", 0, 4) === "RIFF" &&
        bytes.toString("latin1", 8, 15) === "WEBPVP8" ? "webp" : undefined;
  }
}

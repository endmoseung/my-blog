export function isPostSlug(slug: string): boolean {
  return slug.length > 0 && new TextEncoder().encode(slug).byteLength <= 251 && slug !== "." && slug !== ".." &&
    !slug.includes("/") && !slug.includes("\\") && !slug.includes("\0");
}

/** The address of a file for the site, or null when there is no file. */
export const mediaUrl = (id: string | null) => (id ? `/api/media/${id}` : null);

/** The photo of a comment. The site knows its size before it loads, so the page does not jump. */
export type PhotoView = { url: string; width: number; height: number };
export const photoFields = { select: { id: true, width: true, height: true } } as const;
export const toPhoto = (photo: { id: string; width: number; height: number } | null): PhotoView | null =>
  photo && { url: `/api/media/${photo.id}`, width: photo.width, height: photo.height };

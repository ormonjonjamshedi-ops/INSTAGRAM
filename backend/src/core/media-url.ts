/** The address of a file for the site, or null when there is no file. */
export const mediaUrl = (id: string | null) => (id ? `/api/media/${id}` : null);

import { api } from '../../shared/api/client';
import { makeSmall } from './make-small';

/** Makes the photo small, sends it and gives the id of the file on the server. */
export async function uploadPhoto(chosen: File): Promise<string> {
  const { file, width, height } = await makeSmall(chosen);
  const { media } = await api<{ media: { id: string } }>(`/media?width=${width}&height=${height}`, { method: 'POST', body: file });
  return media.id;
}

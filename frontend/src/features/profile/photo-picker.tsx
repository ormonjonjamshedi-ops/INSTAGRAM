// My photo with the buttons "choose" and "remove". The photo is saved at once, without the button of the form.
import { useMutation } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api, ApiError } from '../../shared/api/client';
import { Avatar } from '../../shared/ui/avatar';
import { useShowMe, type Me } from '../auth/use-me';
import { makeSmall } from '../media/make-small';

const badFile = ['FILE_TOO_LARGE', 'FILE_TYPE', 'FILE_BROKEN'];

/** Saves a photo; null removes it. The page keeps it, so that its own button can wait while `isPending`. */
export function useSavePhoto() {
  const showMe = useShowMe();
  return useMutation({
    mutationFn: (file: File | null) => (file ? sendPhoto(file) : api<{ user: Me }>('/me/avatar', { method: 'DELETE' })),
    onSuccess: ({ user }) => showMe(user),
  });
}

type PhotoPickerProps = { me: Me; photo: ReturnType<typeof useSavePhoto>; isLocked?: boolean };

export function PhotoPicker({ me, photo, isLocked = false }: PhotoPickerProps) {
  const { t, i18n } = useTranslation('profile');
  const { mutate, variables, error, isPending } = photo; // after a failure `variables` still has the chosen file
  const isDisabled = isPending || isLocked;
  const code = error instanceof ApiError && i18n.exists(`profile:photo.errors.${error.code}`) ? error.code : 'UNKNOWN';

  return (
    <div className="mb-6 flex flex-col items-center gap-3">
      <Avatar url={me.avatarUrl} className="size-28" />
      <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm font-semibold">
        <label className="cursor-pointer rounded text-accent hover:opacity-70 has-focus-visible:outline-2 has-disabled:cursor-default has-disabled:opacity-50">
          {t('photo.choose')}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={isDisabled} className="sr-only"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) mutate(file);
              event.target.value = ''; // the same file can be chosen again
            }} />
        </label>
        {me.avatarUrl && (
          <button type="button" disabled={isDisabled} onClick={() => mutate(null)} className="cursor-pointer hover:opacity-70 disabled:cursor-default disabled:opacity-50">
            {t('photo.remove')}
          </button>
        )}
      </div>
      {isPending && <p role="status" className="text-sm text-muted">{t('photo.sending')}</p>}
      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-2 text-sm">
          <CircleAlert aria-hidden className="size-5 shrink-0" />
          {t(`photo.errors.${code}`)}
          {!badFile.includes(code) && variables !== undefined && (
            <button type="button" disabled={isDisabled} onClick={() => mutate(variables)} className="cursor-pointer font-semibold text-accent hover:opacity-70">{t('photo.retry')}</button>
          )}
        </div>
      )}
    </div>
  );
}

async function sendPhoto(chosen: File): Promise<{ user: Me }> {
  const { file, width, height } = await makeSmall(chosen);
  const { media } = await api<{ media: { id: string } }>(`/media?width=${width}&height=${height}`, { method: 'POST', body: file });
  return api('/me/avatar', { method: 'PUT', body: { mediaId: media.id } });
}

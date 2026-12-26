// The form of a product. "New product" and "Edit the product" both use it.
import { CircleAlert } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton } from '../../shared/ui/button-style';
import { ApiError } from '../../shared/api/client';
import type { UploadItem } from '../media/use-upload-list';
import type { PostView, Product } from '../post/api';
import { countLetters } from '../post/count-letters';
import { FileList } from '../post/file-list';
import { MAX_FILES, usePostFiles } from '../post/use-post-files';
import { useSaveProduct } from './api';
import { currencies, readPrice, writePrice } from './price';

const MAX_TITLE = 100;
const MAX_CAPTION = 2200;
const field = 'w-full rounded-lg border border-border bg-surface px-3 py-2.5 text-base disabled:text-muted';

type ProductFormProps = {
  old?: PostView & { product: Product }; // without it this is a new product
  onSaved: (post: PostView) => void;
  children?: ReactNode; // for example, "Cancel"
};

export function ProductForm({ old, onSaved, children }: ProductFormProps) {
  const { t } = useTranslation('shop');
  const id = useId();
  const [title, setTitle] = useState(old?.product.title ?? '');
  const [price, setPrice] = useState(old ? writePrice(old.product.priceCents) : '');
  const [currency, setCurrency] = useState<Product['currency']>(old?.product.currency ?? 'TJS');
  const [caption, setCaption] = useState(old?.caption ?? '');
  const [saved] = useState(() => (old?.media ?? []).map((file, i): UploadItem => ({
    key: file.id, name: t('post:form.photo', { number: i + 1 }), kind: 'photo', previewUrl: file.url, state: 'ready', progress: 1, media: file,
  })));
  const list = usePostFiles(saved);
  const { mutate, isPending, isSuccess, error } = useSaveProduct(old?.id ?? null, onSaved);
  const isSending = isPending || isSuccess; // also after a success, until the next page opens

  const { files } = list;
  const mediaIds = files.flatMap((file) => (file.state === 'ready' && file.media ? [file.media.id] : []));
  const priceCents = readPrice(price);
  const problems = {
    video: files.some((file) => file.kind === 'video'),
    title: countLetters(title.trim()) > MAX_TITLE,
    price: price.trim() !== '' && priceCents === null,
    caption: countLetters(caption) > MAX_CAPTION,
  };
  const hasProblem = Object.values(problems).includes(true);
  const isReady = files.length > 0 && files.length <= MAX_FILES && mediaIds.length === files.length && title.trim() !== '' && priceCents !== null && !hasProblem;

  let button = t(old ? 'form.save' : 'form.publish');
  if (error) button = t('post:retry');
  if (isSending) button = t('form.sending');

  return (
    <fieldset disabled={isSending} className="min-w-0 overflow-hidden rounded-xl border border-border">
      <h1 className="border-b border-border py-3 text-center font-semibold">{t(old ? 'edit' : 'new')}</h1>
      <FileList list={list} />
      <div className="flex flex-col gap-3 border-t border-border p-4">
        {problems.video && <Problem>{t('form.noVideo')}</Problem>}
        <Labelled id={`${id}-title`} name={t('form.title')}>
          <input id={`${id}-title`} value={title} onChange={(event) => setTitle(event.target.value)} aria-invalid={problems.title} className={field} />
        </Labelled>
        {problems.title && <Problem>{t('form.longTitle', { max: MAX_TITLE })}</Problem>}
        <div className="flex gap-3">
          <Labelled id={`${id}-price`} name={t('form.price')}>
            <input id={`${id}-price`} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} aria-invalid={problems.price} className={field} />
          </Labelled>
          <Labelled id={`${id}-currency`} name={t('form.currency')}>
            <select id={`${id}-currency`} value={currency} onChange={(event) => setCurrency(event.target.value as Product['currency'])} className={field}>
              {currencies.map((one) => <option key={one} value={one}>{t(`currency.${one}`)}</option>)}
            </select>
          </Labelled>
        </div>
        {problems.price && <Problem>{t('form.badPrice')}</Problem>}
        <Labelled id={`${id}-caption`} name={t('form.caption')}>
          <textarea id={`${id}-caption`} rows={5} value={caption} onChange={(event) => setCaption(event.target.value)} aria-invalid={problems.caption} className={field} />
        </Labelled>
        {problems.caption && <Problem>{t('form.longCaption', { max: MAX_CAPTION })}</Problem>}
        {error && !isSending && <Problem>{t(`errors.${reasonOf(error)}`)}</Problem>}
        <button type="button" disabled={!isReady} className={mainButton}
          onClick={() => priceCents !== null && mutate({ title: title.trim(), priceCents, currency, caption, mediaIds })}>
          {button}
        </button>
        {children}
      </div>
    </fieldset>
  );
}

function reasonOf(error: Error) {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.status === 0) return 'noAnswer';
  if (error.code === 'NOT_SELLER') return 'notSeller';
  if (error.status === 404) return 'gone';
  return error.fields.mediaIds ? 'badFiles' : 'failed';
}

const Labelled = ({ id, name, children }: { id: string; name: string; children: ReactNode }) => (
  <div className="flex min-w-0 flex-1 flex-col gap-1">
    <label htmlFor={id} className="text-xs font-semibold text-muted">{name}</label>
    {children}
  </div>
);

const Problem = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="flex items-center gap-2 text-sm">
    <CircleAlert aria-hidden className="size-5 shrink-0" />
    {children}
  </p>
);

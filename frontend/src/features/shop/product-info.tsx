// The name, the price and the button "Write to the seller" under the photos of a product.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { chatPath, openConversation, refreshConversation } from '../messages/api';
import { reasonOf, sendMessage } from '../messages/outbox';
import type { PostView, Product } from '../post/api';
import { useSetSold } from './api';
import { usePriceText } from './price';

export function ProductInfo({ post, product }: { post: PostView; product: Product }) {
  const { t } = useTranslation('shop');
  const priceText = usePriceText();
  return (
    <div className="pb-3">
      <p className="font-semibold wrap-anywhere">{product.title}</p>
      <p className="flex flex-wrap items-center gap-2 text-lg font-bold">
        {priceText(product)}
        {product.isSold && <span className="rounded-full bg-surface px-3 py-1 text-xs font-semibold">{t('sold')}</span>}
      </p>
      {!post.viewer.isOwner && !product.isSold && <WriteToSeller post={post} />}
    </div>
  );
}

/** Opens the chat with the seller and puts the product there. The person writes the rest himself. */
function WriteToSeller({ post }: { post: PostView }) {
  const { t } = useTranslation('shop');
  const router = useRouter();
  const client = useQueryClient();
  const messageId = useRef(crypto.randomUUID()); // the same for every try, so one press never writes twice
  const { mutate, isPending, isError } = useMutation({
    mutationFn: async () => {
      const { id, last } = await openConversation(post.author.id);
      if (last?.post?.id === post.id) return id; // the product stands at the end of the chat already
      try {
        await sendMessage(id, messageId.current, { postId: post.id });
      } catch (error) {
        // The seller has not accepted my first message yet: the chat itself says so.
        if (reasonOf(error) !== 'wait') throw error;
      }
      return id;
    },
    onSuccess: (id) => {
      messageId.current = crypto.randomUUID();
      refreshConversation(client, id);
      router.push(chatPath(id));
    },
  });
  return (
    <>
      <button type="button" disabled={isPending} onClick={() => mutate()} className={`mt-2 w-full ${mainButton}`}>{t('write')}</button>
      {isError && <p role="alert" className="mt-1 text-center text-xs text-muted">{t('writeFailed')}</p>}
    </>
  );
}

/** Only for the owner. */
export function SoldButton({ id, isSold }: { id: string; isSold: boolean }) {
  const { t } = useTranslation('shop');
  const { mutate, isPending, isError } = useSetSold(id);
  return (
    <div className="pb-2">
      <button type="button" disabled={isPending} onClick={() => mutate(!isSold)} className={`w-full ${quietButton}`}>{t(isSold ? 'sellAgain' : 'markSold')}</button>
      {isError && <p role="alert" className="mt-1 text-center text-xs text-muted">{t('errors.failed')}</p>}
    </div>
  );
}

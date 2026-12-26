// Лента на главной странице: мой круг, потом рекомендации. Следующая часть приходит сама.
import { Camera, LoaderCircle, Repeat2 } from 'lucide-react';
import { Fragment, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { adAfter, adsFor, useEnough, useFeedAds } from '../ads/api';
import type { PostView } from '../post/api';
import { PostCard } from '../post/post-card';
import { useSuggestedProducts } from '../shop/api';
import { useFeed, type FeedItem } from './api';

const POSTS_BEFORE_PRODUCT = 5;

export function Feed() {
  const { t } = useTranslation(['feed', 'shell', 'shop', 'ads']);
  const { data, error, isFetching, isFetchingNextPage, isFetchNextPageError, hasNextPage, fetchNextPage, refetch } = useFeed();
  const items = withoutRepeats(data?.pages.flatMap((part) => part.items) ?? []);
  // When the goods or the ads have ended, or the server gives none, the feed goes on without them.
  const goodsNeeded = Math.floor(items.length / POSTS_BEFORE_PRODUCT);
  const products = useEnough(useSuggestedProducts(goodsNeeded > 0), goodsNeeded, idOf);
  const adsNeeded = adsFor(items.length);
  const ads = useEnough(useFeedAds(adsNeeded > 0), adsNeeded, idOf);
  const firstSuggested = items.find((item) => item.section === 'suggested');

  if (data && items.length === 0) return <EmptyState icon={Camera} title={t('shell:home.empty')} />;
  return (
    <div className="flex flex-col gap-10">
      {items.map((item, i) => (
        <Fragment key={item.key}>
          {item === firstSuggested && <h2 className="mx-auto w-full max-w-[470px] font-semibold">{t('suggested')}</h2>}
          <PostCard post={item.post}>
            {item.repostedBy && (
              <p className="flex items-center gap-2 pb-2 text-xs text-muted">
                <Repeat2 aria-hidden className="size-4 shrink-0" />
                <span className="truncate">{t('repostedBy', { name: item.repostedBy.username })}</span>
              </p>
            )}
          </PostCard>
          <Extra post={ads[adAfter(i + 1)]} name={t('ads:ad')} />
          {/* After the posts number 5, 10, 15… stands one product. */}
          <Extra post={products[(i + 1) / POSTS_BEFORE_PRODUCT - 1]} name={t('shop:recommended')} />
        </Fragment>
      ))}
      {error && !isFetching && (
        <div role="alert" className="flex flex-col items-center gap-3 py-10 text-muted">
          {t('failed')}
          <button type="button" className={quietButton} onClick={() => void (isFetchNextPageError ? fetchNextPage() : refetch())}>{t('retry')}</button>
        </div>
      )}
      {(isFetchingNextPage || (!data && isFetching)) && (
        <p role="status" className="flex items-center justify-center gap-3 py-10 text-muted">
          <LoaderCircle aria-hidden className="size-5 animate-spin" />
          {t('loading')}
        </p>
      )}
      {hasNextPage && !isFetching && !error && <EndOfList onSeen={() => void fetchNextPage()} />}
    </div>
  );
}

const idOf = (post: PostView) => post.id;

/** An ad or a product between the posts. Above it stands what it is. */
function Extra({ post, name }: { post: PostView | undefined; name: string }) {
  if (!post) return null;
  return <PostCard post={post}><p className="pb-2 text-xs font-semibold text-muted">{name}</p></PostCard>;
}

/** Невидимая черта под последним постом. Когда до неё остаётся один экран, просим следующую часть. */
function EndOfList({ onSeen }: { onSeen: () => void }) {
  const line = useRef<HTMLDivElement>(null);
  const seen = useRef(onSeen);
  useEffect(() => {
    seen.current = onSeen;
  });
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) seen.current();
    }, { rootMargin: '0px 0px 100% 0px' });
    observer.observe(line.current!);
    return () => observer.disconnect();
  }, []);
  return <div ref={line} />;
}

/** Пока человек читал, пост мог перейти из одной части в другую. Оставляем первый. */
const withoutRepeats = <T extends Pick<FeedItem, 'key'>>(items: T[]) =>
  items.filter((item, index) => items.findIndex((other) => other.key === item.key) === index);

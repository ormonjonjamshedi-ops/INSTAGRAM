// Posts as small pictures in three columns: the tabs of a profile.
import { Clapperboard, Copy, Grid3x3, LoaderCircle, Play, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { EmptyState } from '../../shared/ui/empty-state';
import { reelPath, useUserReels } from '../reels/api';
import { usePriceText } from '../shop/price';
import { PrivateAccount } from '../follow/private-account';
import { isStatus, postDate, postPath, useUserPosts, type PostView, type usePostList } from './api';

export function PostGrid({ username }: { username: string }) {
  const { t } = useTranslation('profile');
  const list = useUserPosts(username);
  if (isStatus(list.error, 403)) return <PrivateAccount />; // the account was closed a moment ago
  return <PostList list={list} icon={Grid3x3} empty={t('empty.posts')} />;
}

export function ReelGrid({ username }: { username: string }) {
  const { t } = useTranslation('profile');
  const list = useUserReels(username);
  if (isStatus(list.error, 403)) return <PrivateAccount />;
  return <PostList list={list} icon={Clapperboard} empty={t('empty.reels')} isReels />;
}

type PostListProps = {
  list: ReturnType<typeof usePostList>;
  icon: LucideIcon; // these two are shown when there are no posts
  empty: string;
  showAuthor?: boolean; // the posts of different people: a repost shows whose post it is
  isReels?: boolean; // tall pictures that open the screen of reels
  isShown?: (post: PostView) => boolean; // without it all posts are shown
  onChoose?: (post: PostView) => void; // a press chooses the post and opens no page
};

export function PostList({ list, icon, empty, showAuthor = false, isReels = false, isShown = () => true, onChoose }: PostListProps) {
  const { t } = useTranslation('post');
  const { data, error, isFetching, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = list;
  const posts = data?.pages.flatMap((page) => page.items).filter(isShown);

  if (!posts && isFetching) {
    return (
      <p role="status" className="flex items-center justify-center gap-3 py-20 text-muted">
        <LoaderCircle aria-hidden className="size-5 animate-spin" />
        {t('list.loading')}
      </p>
    );
  }
  if (!posts) {
    return (
      <div role="alert" className="flex flex-col items-center gap-3 py-20 text-muted">
        {t('list.failed')}
        <button type="button" className={quietButton} onClick={() => void refetch()}>{t('retry')}</button>
      </div>
    );
  }
  if (posts.length === 0 && !hasNextPage) return <EmptyState icon={icon} heading="h2" title={empty} />;

  return (
    <>
      <ul className="grid grid-cols-3 gap-1">
        {posts.map((post) => <li key={post.id}><Tile post={post} showAuthor={showAuthor} isReel={isReels} onChoose={onChoose} /></li>)}
      </ul>
      {error && !isFetching && <p role="alert" className="pt-3 text-center text-sm text-muted">{t('list.failed')}</p>}
      {hasNextPage && (
        <button type="button" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()} className={`my-3 w-full ${quietButton}`}>
          {t('list.more')}
        </button>
      )}
    </>
  );
}

type TileProps = { post: PostView; showAuthor: boolean; isReel: boolean; onChoose?: (post: PostView) => void };

function Tile({ post, showAuthor, isReel, onChoose }: TileProps) {
  const { t } = useTranslation('post');
  const priceText = usePriceText();
  const { product } = post;
  const first = post.media[0];
  const picture = 'size-full object-cover';
  const look = `relative block w-full cursor-pointer ${isReel ? 'aspect-[9/16]' : 'aspect-square'} overflow-hidden bg-surface hover:opacity-85`;
  const inside = (
    <>
      <span className="sr-only">{product ? t('shop:item', { title: product.title, price: priceText(product) }) : t('list.open', { date: postDate(post.createdAt) })}</span>
      {first?.kind === 'IMAGE' && <img src={first.url} alt="" loading="lazy" className={picture} />}
      {first?.kind === 'VIDEO' && <video src={first.url} aria-hidden muted playsInline preload="metadata" tabIndex={-1} className={picture} />}
      <span className="absolute top-1.5 right-1.5 flex gap-1">
        {post.media.some((file) => file.kind === 'VIDEO') && <Mark icon={Play} name={t('list.hasVideo')} />}
        {post.media.length > 1 && <Mark icon={Copy} name={t('list.hasMany')} />}
      </span>
      {product && (
        <span className="absolute inset-x-1.5 bottom-1.5 flex flex-col items-start gap-1 text-xs text-text">
          {product.isSold && <span className="rounded-full bg-bg px-2 py-0.5 font-semibold">{t('shop:sold')}</span>}
          <span aria-hidden className="max-w-full rounded-lg bg-bg px-2 py-0.5">
            <span className="block truncate">{product.title}</span>
            <b className="block wrap-anywhere">{priceText(product)}</b>
          </span>
        </span>
      )}
      {showAuthor && !product && <span className="absolute inset-x-1.5 bottom-1.5 flex"><span className="truncate rounded-full bg-bg px-2 py-0.5 text-xs text-text">{post.author.username}</span></span>}
    </>
  );
  if (onChoose) return <button type="button" onClick={() => onChoose(post)} className={look}>{inside}</button>;
  return <Link href={isReel ? reelPath(post.id) : postPath(post.id)} className={look}>{inside}</Link>;
}

function Mark({ icon: Icon, name }: { icon: typeof Play; name: string }) {
  return (
    <span role="img" aria-label={name} title={name} className="rounded-full bg-bg p-1 text-text">
      <Icon aria-hidden className="size-3.5" />
    </span>
  );
}

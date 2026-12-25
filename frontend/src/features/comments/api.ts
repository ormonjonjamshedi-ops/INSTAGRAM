// Comments: all requests to the server and the memory of its answers.
import { useInfiniteQuery, useMutation, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';
import { isStatus } from '../post/api';

export type PhotoView = { url: string; width: number; height: number };
export type CommentView = {
  id: string;
  parentId: string | null; // null = a comment of the post itself, not a reply
  author: { id: string; username: string; fullName: string; avatarUrl: string | null };
  text: string; // empty when there is only a photo
  photo: PhotoView | null;
  createdAt: string;
  counts: { likes: number; replies: number };
  viewer: { liked: boolean; canDelete: boolean };
};

type Part = { items: CommentView[]; nextCursor: string | null; canReact?: boolean };
type Parts = InfiniteData<Part>;

/** `mainId` is the comment whose replies we want, null means the comments of the post. */
const listKey = (postId: string, mainId: string | null) => ['comments', postId, mainId ?? 'main'];

export function useCommentList(postId: string, mainId: string | null) {
  const path = mainId ? `/comments/${mainId}/replies` : `/posts/${postId}/comments`;
  return useInfiniteQuery({
    queryKey: listKey(postId, mainId),
    queryFn: ({ pageParam }) => api<Part>(`${path}?limit=10${pageParam && `&cursor=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    retry: false, // the list has its own "again" button
  });
}

/** Two parts can have the same comment: somebody liked it between our requests, or I have just written it. */
export function withoutRepeats(comments: CommentView[]): CommentView[] {
  return [...new Map(comments.map((comment) => [comment.id, comment])).values()];
}

type NewComment = { text: string; mediaId?: string };

/** Writes a comment, or a reply when `mainId` is given. */
export function useAddComment(postId: string, mainId: string | null) {
  const client = useQueryClient();
  const mutationKey = ['add-comment', postId, mainId];
  const queryKey = listKey(postId, mainId);
  const { mutate, isPending, error } = useMutation({
    mutationKey,
    mutationFn: async (comment: NewComment) => {
      const body = { ...comment, parentId: mainId ?? undefined };
      return (await api<{ comment: CommentView }>(`/posts/${postId}/comments`, { method: 'POST', body })).comment;
    },
    onSuccess: async (comment) => {
      await client.cancelQueries({ queryKey }); // an old answer must not replace the new list
      client.setQueryData<Parts>(queryKey, (list) => list && { ...list, pages: addTo(list.pages, comment) });
      loadStopped(client, queryKey);
      if (mainId) {
        changeComment(client, postId, mainId, (main) => ({ ...main, counts: { ...main.counts, replies: main.counts.replies + 1 } }));
      }
      refreshPost(client, postId);
    },
    onError: (failure) => {
      // No answer: the comment may be written already, so we look at the list again.
      if (isStatus(failure, 0)) void client.invalidateQueries({ queryKey });
      if (isStatus(failure, 404)) refreshPost(client, postId);
    },
  });
  return {
    isPending,
    error,
    send: (comment: NewComment, onAdded: () => void) => {
      if (client.isMutating({ mutationKey }) === 0) mutate(comment, { onSuccess: onAdded }); // one press, one comment
    },
  };
}

/** A new comment is the first one, a new reply is the last one. */
function addTo(parts: Part[], comment: CommentView): Part[] {
  const place = comment.parentId ? parts.length - 1 : 0;
  return parts.map((part, i) => {
    if (i !== place) return part;
    return { ...part, items: comment.parentId ? [...part.items, comment] : [comment, ...part.items] };
  });
}

/** Likes the comment, and if it is liked already, takes the like back. */
export function useLikeComment(postId: string, { id, viewer: { liked } }: CommentView) {
  const client = useQueryClient();
  const mutationKey = ['like-comment', id];
  const { mutate, isError } = useMutation({
    mutationKey,
    mutationFn: () => api(`/comments/${id}/like`, { method: liked ? 'DELETE' : 'PUT' }),
    onSuccess: async () => {
      await client.cancelQueries({ queryKey: ['comments', postId] });
      changeComment(client, postId, id, (comment) => ({
        ...comment,
        counts: { ...comment.counts, likes: comment.counts.likes + (liked ? -1 : 1) },
        viewer: { ...comment.viewer, liked: !liked },
      }));
      loadStopped(client, ['comments', postId]);
    },
  });
  return {
    isError,
    press: () => {
      if (client.isMutating({ mutationKey }) === 0) mutate(); // the first press has no answer yet
    },
  };
}

export function useDeleteComment(postId: string, { id, parentId }: CommentView) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await api(`/comments/${id}`, { method: 'DELETE' });
      } catch (error) {
        // The first answer could be lost on its way. Then the second try finds no comment, and that is what we want.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: async () => {
      await client.cancelQueries({ queryKey: ['comments', postId] });
      changeComment(client, postId, id, () => null);
      if (parentId) {
        changeComment(client, postId, parentId, (main) => ({ ...main, counts: { ...main.counts, replies: main.counts.replies - 1 } }));
      }
      loadStopped(client, ['comments', postId]);
      refreshPost(client, postId);
    },
  });
}

/** Changes one comment in every list of the post. `change` gives null to remove it. */
function changeComment(client: QueryClient, postId: string, id: string, change: (comment: CommentView) => CommentView | null) {
  client.setQueriesData<Parts>({ queryKey: ['comments', postId] }, (list) => list && {
    ...list,
    pages: list.pages.map((part) => ({
      ...part,
      items: part.items.flatMap((comment) => (comment.id === id ? change(comment) ?? [] : comment)),
    })),
  });
}

/** cancelQueries also stops a list that has not come for the first time yet. Nobody else asks for it again, so we do. */
function loadStopped(client: QueryClient, queryKey: string[]) {
  void client.refetchQueries({ queryKey, type: 'active', predicate: (query) => query.state.data === undefined });
}

/** The number of comments has changed, or the post does not exist any more. */
function refreshPost(client: QueryClient, postId: string) {
  void client.invalidateQueries({ queryKey: ['post', postId] });
  void client.invalidateQueries({ queryKey: ['feed'] });
}

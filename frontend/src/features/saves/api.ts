// Saved posts: the requests to the server.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { PostView } from '../post/api';

/** Saves the post, and if it is saved already, takes it out. */
export function useSave(postId: string, isSaved: boolean) {
  const client = useQueryClient();
  const mutationKey = ['save', postId];
  const { mutate, isError } = useMutation({
    mutationKey,
    mutationFn: () => api(`/posts/${postId}/save`, { method: isSaved ? 'DELETE' : 'PUT' }),
    onSuccess: () => {
      client.setQueryData<PostView>(['post', postId], (post) => post && { ...post, viewer: { ...post.viewer, saved: !isSaved } });
      // Every place that can show this post asks the server again.
      for (const queryKey of [['post', postId], ['saved'], ['feed'], ['user']]) void client.invalidateQueries({ queryKey });
    },
  });
  return {
    isError,
    press: () => {
      if (client.isMutating({ mutationKey }) === 0) mutate(); // the first press has no answer yet
    },
  };
}

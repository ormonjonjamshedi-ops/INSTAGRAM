// Groups: the requests to the server.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, ApiError } from '../../shared/api/client';
import type { Card } from '../follow/api';
import { uploadPhoto } from '../media/upload-photo';
import { refreshConversation, type Conversation } from './api';

export const MAX_OTHERS = 31; // a group has 32 people with me
export const MIN_OTHERS = 2;
export const MAX_NAME = 50;

export type Member = Card & { isAdmin: boolean };

/** What the person sees when the server says no: the key of a text in "messages:group.errors". */
export function groupError(error: unknown): 'full' | 'gone' | 'photo' | 'noAnswer' | 'failed' {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.code === 'GROUP_FULL') return 'full';
  if (error.code === 'NO_ANSWER') return 'noAnswer';
  if (['FILE_TOO_LARGE', 'FILE_TYPE', 'FILE_BROKEN'].includes(error.code)) return 'photo';
  return error.status === 404 ? 'gone' : 'failed';
}

export function useCreateGroup(onMade: (id: string) => void) {
  const client = useQueryClient();
  const [id] = useState(() => crypto.randomUUID()); // the second try has the same id, so there is only one group
  return useMutation({
    mutationFn: ({ name, people }: { name: string; people: Card[] }) => api<{ conversation: Conversation }>('/conversations/groups', {
      method: 'POST', body: { id, name, userIds: people.map((person) => person.id) },
    }),
    onSuccess: ({ conversation }) => {
      client.setQueryData(['conversation', conversation.id], conversation);
      void client.invalidateQueries({ queryKey: ['conversations'] });
      onMade(conversation.id);
    },
  });
}

/** The key starts like the key of the chat, so a live signal refreshes the members too. */
export function useMembers(id: string) {
  return useQuery({
    queryKey: ['conversation', id, 'members'],
    queryFn: async () => (await api<{ items: Member[] }>(`/conversations/${id}/members`)).items,
    retry: false,
  });
}

/** Changes the name, or the photo: a file is the new photo, null removes it. */
export function useEditGroup(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, photo }: { name?: string; photo?: File | null }) =>
      api(`/conversations/${id}/group`, { method: 'PATCH', body: { name, mediaId: photo ? await uploadPhoto(photo) : photo } }),
    onSuccess: () => refreshConversation(client, id),
  });
}

export function useAddMembers(id: string, onAdded: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (people: Card[]) => api(`/conversations/${id}/members`, { method: 'POST', body: { userIds: people.map((person) => person.id) } }),
    onSuccess: () => {
      refreshConversation(client, id);
      onAdded();
    },
  });
}

/** Removes a person. With my own id I leave the group. */
export function useRemoveMember(id: string, onRemoved: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => api(`/conversations/${id}/members/${userId}`, { method: 'DELETE' }),
    onSuccess: () => {
      onRemoved();
      refreshConversation(client, id);
    },
  });
}

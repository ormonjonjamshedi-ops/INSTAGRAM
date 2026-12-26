// Messages: all requests to the server and the memory of its answers.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import { api, ApiError } from '../../shared/api/client';
import type { Card } from '../follow/api';
import type { Product } from '../post/api';
import type { LoneStory } from '../stories/api';

export type Message = {
  id: string;
  number: number; // a newer message has a bigger number
  isMine: boolean;
  sender?: Card | null; // null = the account is deleted. An older server does not send this and the next two
  event?: 'CREATED' | 'ADDED' | 'REMOVED' | 'LEFT' | 'NAMED' | 'PHOTO' | 'CALL' | 'MISSED' | null; // a line about the group or a call: the sender did it
  target?: Card | null; // whom he added or removed
  durationSec?: number | null; // how long the call was
  createdAt: string;
  kind: 'TEXT' | 'FILE' | 'POST' | 'STORY' | 'EVENT';
  text: string | null;
  file: { id: string; kind: 'IMAGE' | 'VIDEO' | 'AUDIO'; url: string; width: number; height: number; durationSec: number | null } | null;
  once?: OnceState | null; // everybody can open the file only once; `file` is null then. An older server does not send it
  post: PostLook | null; // null = I may not see it
  story: LoneStory | null; // null = I may not see it, or it is older than 24 hours
  isForwarded?: boolean; // copied from another chat
  reactions?: Reaction[]; // the site can be newer than the server for some minutes, then it is missing
};

/** `isOpened`: I have opened it. `viewCount`: how many people have opened my file. */
export type OnceState = { kind: 'IMAGE' | 'VIDEO' | 'AUDIO'; isOpened: boolean; viewCount: number };

/** One person has one reaction to a message. */
export type Reaction = { user: Card; isMine: boolean; emoji: string };

/** The short look of a post. `isReel`: its only file is a video. */
export type PostLook = { id: string; author: Card; caption: string; cover: { kind: 'IMAGE' | 'VIDEO'; url: string } | null; isReel: boolean; product?: Pick<Product, 'title' | 'priceCents' | 'currency'> };

/** What is inside a message, without who has sent it. */
export type Content = Pick<Message, 'kind' | 'text' | 'file' | 'once' | 'post' | 'story'>;

export type Group = { name: string; photoUrl: string | null; memberCount: number; isAdmin: boolean };

export type Conversation = {
  id: string;
  person: Card | null; // null = the account is deleted, or it is a group
  group?: Group | null; // null = a talk of two people; an older server does not send it
  isRequest: boolean;
  canCall?: boolean; // both have accepted the talk. An older server does not send it
  writing: 'OPEN' | 'WAIT' | 'GONE'; // WAIT = a private account has not accepted my first message yet
  isUnread: boolean;
  isMuted?: boolean; // an older server does not send it
  last: Message | null;
  seenId: string | null; // my last message that the other person has read
};

export type Box = 'main' | 'requests';
type Part<T> = { items: T[]; nextCursor: string | null };

export const chatPath = (id: string) => `/messages/${id}`;

/** My conversations or my requests, ten at a time. */
export function useConversations(box: Box) {
  return useInfiniteQuery({
    queryKey: ['conversations', box],
    queryFn: ({ pageParam }) => api<Part<Conversation>>(`/conversations?box=${box}${pageParam && `&before=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    retry: false, // the list has its own "again" button
  });
}

/** The numbers for the menu and for the link "Requests". */
export function useMessageCounts(): { unread: number; requests: number } {
  const { data } = useQuery({
    queryKey: ['conversations', 'counts'],
    queryFn: () => api<{ unread: number; requests: number }>('/conversations/counts'),
    refetchInterval: 60_000, // people write to us when we do nothing
    retry: false,
  });
  return data ?? { unread: 0, requests: 0 };
}

export function useConversation(id: string) {
  return useQuery({
    queryKey: ['conversation', id],
    queryFn: async () => (await api<{ conversation: Conversation }>(`/conversations/${encodeURIComponent(id)}`)).conversation,
    retry: false,
  });
}

/** The messages of a conversation, new first, twenty at a time. */
export function useMessages(id: string) {
  return useInfiniteQuery({
    queryKey: ['messages', id],
    queryFn: ({ pageParam }) => api<Part<Message>>(`/conversations/${id}/messages${pageParam && `?before=${pageParam}`}`),
    initialPageParam: '',
    getNextPageParam: (part) => part.nextCursor,
    retry: false,
  });
}

/** Two parts can have the same row: something has moved between our requests. */
export const withoutRepeats = <T extends { id: string }>(rows: T[]): T[] => [...new Map(rows.map((row) => [row.id, row])).values()];

/** Something has changed in this conversation: ask the server for everything about it. */
export function refreshConversation(client: QueryClient, id: string) {
  void client.invalidateQueries({ queryKey: ['conversations'] });
  void client.invalidateQueries({ queryKey: ['conversation', id] });
  void client.invalidateQueries({ queryKey: ['messages', id] });
}

/** Finds or makes the conversation with a person. */
export async function openConversation(userId: string): Promise<Conversation> {
  return (await api<{ conversation: Conversation }>('/conversations', { method: 'POST', body: { userId } })).conversation;
}

/** `onOpened` gets the id of the conversation. */
export function useOpenConversation(onOpened: (id: string) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: openConversation,
    onSuccess: (conversation) => {
      client.setQueryData(['conversation', conversation.id], conversation);
      onOpened(conversation.id);
    },
  });
}

/** My answer to a request. */
export function useAnswerChat(id: string, onAnswered: (answer: 'accept' | 'decline') => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (answer: 'accept' | 'decline') => api(`/conversations/${id}/${answer}`, { method: 'POST' }),
    onSuccess: (_nothing, answer) => {
      onAnswered(answer);
      refreshConversation(client, id);
    },
  });
}

/** Muted: messages come as before, but the menu does not count them. */
export function useMute(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (isMuted: boolean) => api(`/conversations/${id}/mute`, { method: isMuted ? 'PUT' : 'DELETE' }),
    onSuccess: async (_nothing, isMuted) => {
      client.setQueryData<Conversation>(['conversation', id], (old) => old && { ...old, isMuted });
      await client.invalidateQueries({ queryKey: ['conversations'] });
    },
  });
}

/** Deletes the conversation from my list, the other person keeps it. */
export function useClearChat(id: string, onCleared: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/conversations/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      onCleared();
      client.removeQueries({ queryKey: ['messages', id] }); // the old messages must not appear for a moment later
      refreshConversation(client, id);
    },
  });
}

/** Tells the server that I have seen the messages up to this number. */
export function useMarkRead(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (number: number) => api(`/conversations/${id}/read`, { method: 'PUT', body: { number } }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['conversations'] });
      void client.invalidateQueries({ queryKey: ['conversation', id] });
    },
  });
}

export function useDeleteMessage(conversationId: string, id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      try {
        await api(`/messages/${id}`, { method: 'DELETE' });
      } catch (error) {
        // The first answer could be lost on its way. Then the second try finds no message, and that is what we want.
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
    },
    onSuccess: async () => {
      await changeMessages(client, conversationId, (messages) => messages.filter((message) => message.id !== id));
      refreshConversation(client, conversationId);
    },
  });
}

/** Gets a file that can be opened only once. With the same `openId` the server answers again for 2 minutes. */
export const openOnce = (id: string, openId: string, signal: AbortSignal) =>
  api<Blob>(`/messages/${id}/open`, { method: 'POST', body: { openId }, signal, timeLimit: 5 * 60_000, wantsFile: true });

/** Changes the newest part of the list that is on the screen now, before the server is asked again. */
export async function changeMessages(client: QueryClient, conversationId: string, change: (messages: Message[], part: number) => Message[]) {
  const queryKey = ['messages', conversationId];
  await client.cancelQueries({ queryKey }); // an old answer must not replace the new list
  client.setQueryData<InfiniteData<Part<Message>>>(queryKey, (list) => list && {
    ...list,
    pages: list.pages.map((part, i) => ({ ...part, items: change(part.items, i) })),
  });
}

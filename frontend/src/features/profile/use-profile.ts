// The profile of any person, as the server shows it to me.
import { useQuery } from '@tanstack/react-query';
import { api } from '../../shared/api/client';
import type { FollowState } from '../follow/api';

export type Profile = {
  id: string;
  username: string;
  fullName: string;
  bio: string;
  avatarUrl: string | null;
  phone: string | null; // null = hidden from me
  counts: { posts: number; followers: number; following: number };
  isMe: boolean;
  followState: FollowState; // какую кнопку подписки показать
  isPrivate: boolean;
  isSeller?: boolean; // has a shop. An older server does not send it
  isBlocked: boolean; // I have blocked this person: the server gives only the photo and the names
  canViewContent: boolean; // false = a private account that I do not follow
};

export const profilePath = (username: string) => `/u/${username}`;

export function useProfile(typedName: string) {
  const username = typedName.toLowerCase(); // /u/ANNA is the same person as /u/anna
  return useQuery({
    queryKey: ['user', username],
    queryFn: async () => (await api<{ profile: Profile }>(`/users/${encodeURIComponent(username)}`)).profile,
    retry: false, // the page has its own "again" button
  });
}

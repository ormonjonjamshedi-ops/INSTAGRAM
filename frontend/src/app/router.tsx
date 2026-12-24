// Which page opens at which address. Layout (the menu) stays around every page.
import type { RouteObject } from 'react-router';
import { AccountPage } from '../features/auth/account-page';
import { GuestOnly, RequireUser } from '../features/auth/guards';
import { LoginPage } from '../features/auth/login-page';
import { RegisterPage } from '../features/auth/register-page';
import { CreatePage } from '../features/create/create-page';
import { ExplorePage } from '../features/explore/explore-page';
import { MessagesPage } from '../features/messages/messages-page';
import { NotificationsPage } from '../features/notifications/notifications-page';
import { ProfilePage } from '../features/profile/profile-page';
import { ReelsPage } from '../features/reels/reels-page';
import { RequestsPage } from '../features/requests/requests-page';
import { SearchPage } from '../features/search/search-page';
import { HomePage } from './home-page';
import { Layout } from './layout';
import { NotFoundPage } from './not-found-page';

export const routes: RouteObject[] = [
  { path: '/login', element: <GuestOnly><LoginPage /></GuestOnly> },
  { path: '/register', element: <GuestOnly><RegisterPage /></GuestOnly> },
  {
    path: '/',
    element: <RequireUser><Layout /></RequireUser>,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'search', element: <SearchPage /> },
      { path: 'explore', element: <ExplorePage /> },
      { path: 'reels', element: <ReelsPage /> },
      { path: 'messages', element: <MessagesPage /> },
      { path: 'notifications', element: <NotificationsPage /> },
      { path: 'requests', element: <RequestsPage /> },
      { path: 'create', element: <CreatePage /> },
      { path: 'profile', element: <ProfilePage /> },
      { path: 'settings/account', element: <AccountPage /> },
      // A new page goes here. Example: { path: 'archive', element: <ArchivePage /> },
      { path: '*', element: <NotFoundPage /> }, // any other address
    ],
  },
];

// Which page opens at which address. Layout (the menu) stays around every page.
import type { RouteObject } from 'react-router';
import { AccountPage } from '../features/auth/account-page';
import { GuestOnly, RequireUser } from '../features/auth/guards';
import { LoginPage } from '../features/auth/login-page';
import { RegisterPage } from '../features/auth/register-page';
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
      { path: 'settings/account', element: <AccountPage /> },
      // A new page goes here. Example: { path: 'search', element: <SearchPage /> },
      { path: '*', element: <NotFoundPage /> }, // any other address
    ],
  },
];

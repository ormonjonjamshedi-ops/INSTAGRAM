// Which page opens at which address. Layout (the menu) stays around every page.
import type { RouteObject } from 'react-router';
import { HomePage } from './home-page';
import { Layout } from './layout';
import { NotFoundPage } from './not-found-page';

export const routes: RouteObject[] = [
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      // A new page goes here. Example: { path: 'search', element: <SearchPage /> },
      { path: '*', element: <NotFoundPage /> }, // any other address
    ],
  },
];

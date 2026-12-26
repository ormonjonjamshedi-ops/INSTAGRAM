import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeCanvas, photo } from '../../test/fake-canvas';
import { anna, noNetwork, profileOf, refuse, startFakeServer } from '../../test/fake-server';
import { resetVideo, videoFile } from '../../test/fake-video';
import { chatOf, listOf, messageOf, noContent, stubScroll } from '../../test/messages';
import { address, openSite } from '../../test/open-site';
import type { PostView, Product } from '../post/api';
import { readPrice, writePrice } from './price';

vi.mock('mediabunny', async () => (await import('../../test/fake-video')).library);

const shirt: Product = { title: 'Куртаи сурх', priceCents: 12_550, currency: 'TJS', isSold: false };
const postOf = (id: string, changes: Partial<PostView> = {}): PostView => ({
  id, author: { id: '2', username: 'bobur', fullName: 'Bobur Aliev', avatarUrl: null }, caption: `Матни ${id}`, hashtags: [],
  media: [{ id: `f${id}`, kind: 'IMAGE', url: `/api/media/f${id}`, width: 100, height: 80 }],
  createdAt: '2026-12-24T10:00:00.000Z', editedAt: null, counts: { likes: 0, comments: 0, reposts: 0 },
  viewer: { liked: false, saved: false, reposted: false, canRepost: false, isOwner: false }, ...changes,
});
const goodOf = (id: string, changes: Partial<Product> = {}, isOwner = false) => {
  const post = postOf(id, { product: { ...shirt, ...changes } });
  return { ...post, author: isOwner ? { id: '1', username: 'anna', fullName: 'Anna Karimova', avatarUrl: null } : post.author, viewer: { ...post.viewer, isOwner } };
};

let server: ReturnType<typeof startFakeServer>;
beforeEach(() => {
  resetVideo();
  fakeCanvas();
  server = startFakeServer();
  stubScroll();
  URL.createObjectURL = () => 'blob:preview';
  URL.revokeObjectURL = vi.fn();
  server.answers['POST /media'] = () => Response.json({ media: { id: 'file1', url: '/api/media/file1' } }, { status: 201 });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

const showPost = (post: PostView) => { server.answers[`GET /posts/${post.id}`] = () => Response.json({ post }); };
const beSeller = (isSeller = true) => { server.answers['GET /users/anna'] = () => Response.json({ profile: profileOf(anna, { isSeller }) }); };
const sent = (what: string) => server.sent.filter((one) => one.what === what).map(({ body }) => body);
const main = () => within(screen.getByRole('main'));
const press = async (name: string) => userEvent.click(await main().findByRole('button', { name }));
const type = (name: string, value: string) => fireEvent.change(main().getByLabelText(name), { target: { value } });
async function open(path: string) {
  openSite(path);
  await screen.findByRole('navigation'); // before it there is only the loading screen
}
/** The spaces inside a number are special ones, so the text is compared without them. */
const flat = (text: string | null) => text?.replace(/\s/g, ' ');

describe('prices', () => {
  it('[034-AC3] what is typed becomes hundredths', () => {
    const cases: [string, number | null][] = [
      ['12', 1200], ['12.5', 1250], ['12,55', 1255], [' 1 200 ', 120_000], ['0.01', 1], ['9999999.99', 999_999_999],
      ['0', null], ['', null], ['-5', null], ['1.999', null], ['12e3', null], ['10000000', null], ['abc', null],
    ];
    for (const [text, cents] of cases) expect(readPrice(text), text).toBe(cents);
    expect([writePrice(1200), writePrice(1250), writePrice(1)]).toEqual(['12', '12.50', '0.01']);
  });
});

describe('the seller', () => {
  it('[034-AC1] the switch in the settings', async () => {
    beSeller(false);
    await open('/settings/profile');
    const control = await main().findByRole('switch', { name: 'Ман фрӯшанда' });
    expect(control.getAttribute('aria-checked')).toBe('false');
    server.answers['PUT /me/seller'] = () => {
      beSeller();
      return Response.json({ isSeller: true });
    };
    await userEvent.click(control);
    expect(sent('PUT /me/seller')).toEqual([{ isSeller: true }]);
    expect((await main().findByRole('link', { name: 'Моли нав' })).getAttribute('href')).toBe('/shop/new');
  });

  it('[034-AC1] an older server has no shop, and the settings work', async () => {
    await open('/settings/profile');
    await main().findByRole('button', { name: 'Сабт кардан' });
    expect(main().queryByRole('switch', { name: 'Ман фрӯшанда' })).toBeNull();
  });

  it('[034-AC2] a new product: the button waits for everything, then its page opens', async () => {
    beSeller();
    const made = goodOf('9', {}, true);
    showPost(made);
    server.answers['POST /products'] = () => Response.json({ post: made }, { status: 201 });
    await open('/shop/new');
    const button = () => main().getByRole<HTMLButtonElement>('button', { name: 'Ба фурӯш гузоштан' });
    fireEvent.change(await main().findByLabelText('Интихоби файлҳо'), { target: { files: [photo('png', 100, 'one')] } });
    await main().findByText('Тайёр');
    expect(button().disabled).toBe(true);
    type('Номи мол', ' Куртаи сурх ');
    type('Нарх', '125,5');
    type('Асъор', 'RUB');
    type('Тавсиф', 'Нав');
    expect(button().disabled).toBe(false);
    await userEvent.click(button());
    await waitFor(() => expect(address()).toBe('/p/9'));
    expect(sent('POST /products')).toEqual([{ title: 'Куртаи сурх', priceCents: 12_550, currency: 'RUB', caption: 'Нав', mediaIds: ['file1'] }]);
  });

  it('[034-AC3] a wrong price, a long name and a video are explained', async () => {
    beSeller();
    await open('/shop/new');
    fireEvent.change(await main().findByLabelText('Интихоби файлҳо'), { target: { files: [videoFile()] } });
    expect(await main().findByText(/танҳо сурат мумкин аст/)).toBeDefined();
    type('Нарх', 'арзон');
    type('Номи мол', 'x'.repeat(101));
    expect(main().getByText(/Нархро бо рақам нависед/)).toBeDefined();
    expect(main().getByText('Ном то 100 ҳарф мумкин аст.')).toBeDefined();
    expect(main().getByRole<HTMLButtonElement>('button', { name: 'Ба фурӯш гузоштан' }).disabled).toBe(true);
  });

  it('[034-AC3] the page of a new product tells a usual person how to become a seller', async () => {
    beSeller(false);
    await open('/shop/new');
    expect((await main().findByRole('link', { name: 'Ба танзимот' })).getAttribute('href')).toBe('/settings/profile');
    expect(main().queryByLabelText('Нарх')).toBeNull();
  });

  it('[034-AC4] editing: the old values are there; without an answer nothing is lost', async () => {
    showPost(goodOf('9', {}, true));
    server.answers['PATCH /products/9'] = noNetwork;
    await open('/shop/9/edit');
    expect((await main().findByLabelText<HTMLInputElement>('Нарх')).value).toBe('125.50');
    type('Нарх', '99');
    await press('Сабт');
    expect(await main().findByText(/Сервер ҷавоб надод/)).toBeDefined();
    expect(main().getByLabelText<HTMLInputElement>('Нарх').value).toBe('99');
    server.answers['PATCH /products/9'] = () => Response.json({ post: goodOf('9', { priceCents: 9900 }, true) });
    await press('Аз нав');
    await waitFor(() => expect(address()).toBe('/p/9'));
    expect(sent('PATCH /products/9').at(-1)).toMatchObject({ title: 'Куртаи сурх', priceCents: 9900, mediaIds: ['f9'] });
  });

  it('[034-AC4] another person cannot open the form, and a product has no form of a post', async () => {
    showPost(goodOf('9'));
    await open('/shop/9/edit');
    expect(await main().findByText('Саҳифа дастрас нест')).toBeDefined();
    cleanup();
    showPost(goodOf('9', {}, true));
    await open('/p/9/edit');
    expect(await main().findByText('Саҳифа дастрас нест')).toBeDefined();
  });

  it('[034-AC5] "sold" and back, "edit" leads to the form of a product', async () => {
    showPost(goodOf('9', {}, true));
    server.answers['PUT /products/9/sold'] = () => {
      const { isSold } = sent('PUT /products/9/sold').at(-1) as { isSold: boolean };
      showPost(goodOf('9', { isSold }, true));
      return Response.json({ post: goodOf('9', { isSold }, true) });
    };
    await open('/p/9');
    expect((await main().findByRole('link', { name: 'Таҳрир' })).getAttribute('href')).toBe('/shop/9/edit');
    expect(main().queryByRole('button', { name: 'Ба фрӯшанда навиштан' })).toBeNull(); // I am the seller
    await press('Ҳамчун фрӯхташуда қайд кардан');
    expect(await main().findByText('Фрӯхта шуд')).toBeDefined();
    await press('Аз нав ба фурӯш гузоштан');
    await waitFor(() => expect(main().queryByText('Фрӯхта шуд')).toBeNull());
  });
});

describe('the profile and the feed', () => {
  it('[034-AC6] the tab of the shop with names, prices and "sold"', async () => {
    beSeller();
    server.answers['GET /users/anna/products'] = listOf([goodOf('1'), goodOf('2', { title: 'Китоб', priceCents: 500_000, currency: 'USD', isSold: true })]);
    await open('/u/anna');
    await userEvent.click(await main().findByRole('tab', { name: 'Мағоза' }));
    const links = (await main().findAllByRole('link')).filter((link) => link.getAttribute('href')?.startsWith('/p/'));
    expect(links.map((link) => flat(link.textContent))).toEqual([
      expect.stringContaining('Куртаи сурх, 125,50 сомонӣ'), expect.stringContaining('Китоб, 5 000 доллар'),
    ]);
    expect(within(links[1]!).getByText('Фрӯхта шуд')).toBeDefined();
    expect(main().getByRole('link', { name: 'Моли нав' })).toBeDefined();
  });

  it('[034-AC6] a person who does not sell has no such tab', async () => {
    beSeller(false);
    await open('/u/anna');
    await main().findByRole('tab', { name: 'Reels' });
    expect(main().queryByRole('tab', { name: 'Мағоза' })).toBeNull();
  });

  const feedOf = (size: number) => listOf(Array.from({ length: size }, (_, i) => ({ key: `p${i + 1}`, section: 'following', repostedBy: null, post: postOf(`p${i + 1}`) })));
  /** What stands in the feed: "p1", or "g1" for a product. */
  const order = () => main().getAllByRole('article').map((card) => /Матни (\w+)/.exec(card.textContent ?? '')?.[1]);

  it('[034-AC8] a product stands after every five posts, each one once', async () => {
    server.answers['GET /feed'] = feedOf(11);
    server.answers['GET /products/suggested?limit=10'] = listOf([goodOf('g1')], 'next');
    server.answers['GET /products/suggested?limit=10&cursor=next'] = listOf([goodOf('g1'), goodOf('g2'), goodOf('g3')]);
    await open('/');
    await waitFor(() => expect(order()).toHaveLength(13));
    expect(order()).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'g1', 'p6', 'p7', 'p8', 'p9', 'p10', 'g2', 'p11']);
    expect(main().getAllByText('Тавсия')).toHaveLength(2);
  });

  it.each([['four posts', 4], ['no goods', 5], ['an error', 10]])('[034-AC8] %s: the feed is as before', async (what, size) => {
    server.answers['GET /feed'] = feedOf(size);
    server.answers['GET /products/suggested'] = what === 'an error' ? () => refuse(500, 'INTERNAL') : listOf(what === 'no goods' ? [] : [goodOf('g1')]);
    await open('/');
    await main().findByText(`Матни p${size}`);
    await new Promise((done) => setTimeout(done, 50));
    expect(order()).toHaveLength(size);
    expect(main().queryByRole('alert')).toBeNull();
  });

  it('[034-AC11] like, comments, share and save are there, repost is not; a like is seen in the feed at once', async () => {
    server.answers['GET /feed'] = feedOf(5);
    server.answers['GET /products/suggested'] = listOf([goodOf('g1')]);
    server.answers['PUT /posts/g1/like'] = () => new Promise(() => {});
    await open('/');
    const card = within((await main().findByText('Тавсия')).closest('article')!);
    expect(card.queryByRole('button', { name: /[Рр]епост/ })).toBeNull();
    expect(card.getByRole('button', { name: 'Комментҳо (0)' })).toBeDefined();
    expect(card.getByRole('button', { name: 'Мубодила' })).toBeDefined();
    await userEvent.click(card.getByRole('button', { name: 'Like мондан (0)' }));
    expect(await card.findByRole('button', { name: /\(1\)/ })).toBeDefined();
  });
});

describe('writing to the seller', () => {
  beforeEach(() => {
    showPost(goodOf('9'));
    server.answers['GET /conversations/c1'] = () => Response.json({ conversation: chatOf() });
    server.answers['GET /conversations/c1/messages'] = listOf([]);
    server.answers['PUT /conversations/c1/read'] = noContent;
    server.answers['POST /conversations/c1/messages'] = () => Response.json({ message: messageOf('m1') }, { status: 201 });
  });
  const look = { id: '9', author: goodOf('9').author, caption: '', cover: null, isReel: false, product: shirt };

  it('[034-AC10] the chat opens with the product in it', async () => {
    server.answers['POST /conversations'] = () => Response.json({ conversation: chatOf() });
    await open('/p/9');
    await press('Ба фрӯшанда навиштан');
    await waitFor(() => expect(address()).toBe('/messages/c1'));
    expect(sent('POST /conversations')).toEqual([{ userId: '2' }]);
    expect(sent('POST /conversations/c1/messages')).toEqual([{ id: expect.any(String), postId: '9' }]);
  });

  it('[034-AC10] the product is the last message already: it is not written again', async () => {
    server.answers['POST /conversations'] = () => Response.json({ conversation: chatOf({ last: messageOf('m1', { kind: 'POST', text: null, post: look }) }) });
    await open('/p/9');
    await press('Ба фрӯшанда навиштан');
    await waitFor(() => expect(address()).toBe('/messages/c1'));
    expect(sent('POST /conversations/c1/messages')).toEqual([]);
  });

  it('[034-AC10] an error is told, and the second try has the same id', async () => {
    server.answers['POST /conversations'] = () => Response.json({ conversation: chatOf() });
    server.answers['POST /conversations/c1/messages'] = noNetwork;
    await open('/p/9');
    await press('Ба фрӯшанда навиштан');
    expect(await main().findByText(/Сӯҳбат кушода нашуд/)).toBeDefined();
    await press('Ба фрӯшанда навиштан');
    await waitFor(() => expect(sent('POST /conversations/c1/messages')).toHaveLength(2));
    const [first, second] = sent('POST /conversations/c1/messages') as { id: string }[];
    expect(first!.id).toBe(second!.id);
  });

  it('[034-AC5] a sold product cannot be asked for', async () => {
    showPost(goodOf('9', { isSold: true }));
    await open('/p/9');
    expect(await main().findByText('Фрӯхта шуд')).toBeDefined();
    expect(main().queryByRole('button', { name: 'Ба фрӯшанда навиштан' })).toBeNull();
  });

  it('[034-AC10] [034-AC12] the product in a chat, and a deleted one', async () => {
    server.answers['GET /conversations/c1/messages'] = listOf([
      messageOf('m2', { kind: 'POST', text: null, post: look }), messageOf('m1', { kind: 'POST', text: null, post: null }),
    ]);
    await open('/messages/c1');
    const link = (await screen.findByText('Куртаи сурх')).closest('a')!;
    expect(link.getAttribute('href')).toBe('/p/9');
    expect(flat(link.textContent)).toContain('125,50 сомонӣ');
    expect(screen.getByText('Пост дастрас нест')).toBeDefined();
  });

  it('[034-AC12] a deleted product: "not found"', async () => {
    server.answers['GET /posts/9'] = () => refuse(404, 'NOT_FOUND');
    await open('/p/9');
    expect(await main().findByText('Саҳифа дастрас нест')).toBeDefined();
  });
});

it('[034-AC13] the form with the keyboard only: every field has a name and its place in the order', async () => {
  showPost(goodOf('9', {}, true));
  await open('/shop/9/edit');
  (await main().findByLabelText('Номи мол')).focus();
  for (const name of ['Нарх', 'Асъор', 'Тавсиф']) {
    await userEvent.tab();
    expect(document.activeElement).toBe(main().getByLabelText(name));
  }
  await userEvent.tab();
  expect(document.activeElement?.textContent).toBe('Сабт');
});

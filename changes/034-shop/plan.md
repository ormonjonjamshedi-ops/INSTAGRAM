---
status: approved
change: "034"
spec: changes/034-shop/spec.md
created: 2026-12-26
---

# 034 — План: мол ҳамчун пост бо нарх

## Approach

Мол як пост аст, ки сатри иловагии `Product` дорад. Пас like, коммент, захира, шикоят, огоҳинома, ҳуқуқи дидан, блок, файлҳо ва фиристодан дар паём бе коди нав кор мекунанд. Кори асосӣ: рӯйхатҳои постҳо молро нишон надиҳанд, ва мол ҷойи худро дар профил ва лента гирад.

## Decisions

- D1 — **`Product` 1:1 бо `Post`**, на ҷадвали мустақил. Ҷадвали мустақил нусхаи дуюми like, коммент, шикоят ва ҳуқуқро талаб мекард. Тавсиф дар `Post.caption` меистад.
- D2 — **Нарх** адади бутун дар садякҳо (`priceCents Int`), то 999 999 999. Асъор enum аст: `TJS`, `RUB`, `USD`.
- D3 — **Як шарт барои рӯйхатҳо:** `onlyPosts` (`product: null`) ва `openProducts(viewerId)` дар `core/access.ts`. `onlyPosts`-ро лента, профил ва шумораи он, Reels, Explore ва hashtag истифода мебаранд. Рӯйхати захирашудаҳо молро нишон медиҳад.
- D4 — **Фрӯшанда** сутуни `User.isSeller` аст. Ҳангоми хомӯшӣ молҳо танҳо аз таб ва лента пинҳон мешаванд; линки рост ва паёмҳои кӯҳна кор мекунанд.
- D5 — **Лента тағйир намеёбад.** Молҳо аз дархости алоҳидаи `GET /api/products/suggested` меоянд ва сайт моли k-умро баъди пости 5k мегузорад. Агар ин дархост ноком шавад, лента бе мол кор мекунад.
- D6 — **Таҳрири мол** танҳо тавассути `/api/products/:id`; `PATCH /api/posts/:id` барои мол 404 медиҳад. Нест кардан ҳамон `DELETE /api/posts/:id` аст. Репости мол 403 медиҳад.
- D7 — **«Ба фрӯшанда навиштан»** роҳи мавҷудаи `openConversation` ва `sendMessage({ postId })` аст, баъд сӯҳбат кушода мешавад. Қоидаҳои дархости паём ҳамон мемонанд.
- D8 — **Экранҳо** қисмҳои мавҷударо истифода мебаранд: `FileList`, `usePostFiles`, `PostCard`, `PostGrid`. Саҳифаҳои нав: `/shop/new`, `/shop/[id]/edit`; саҳифаи мол ҳамон `/p/[id]` аст.
- D9 — **ADR-0008:** мол чаро пост аст.

## Contracts

```prisma
enum Currency { TJS, RUB, USD }
model User { isSeller Boolean @default(false) }
model Product { postId String @id, title String, priceCents Int, currency Currency, soldAt DateTime? }
```

```text
PUT    /api/me/seller                   { isSeller }                       200 { isSeller }
POST   /api/products                    { title, priceCents, currency, caption, mediaIds }  201 { post }
                                        400 VALIDATION_ERROR · 403 NOT_SELLER
PATCH  /api/products/:id                ҳамон майдонҳо, ҳар кадомаш ихтиёрӣ  200 { post }  403 · 404
PUT    /api/products/:id/sold           { isSold }                         200 { post }     403 · 404
GET    /api/products/suggested          ?limit&cursor                      200 { items: PostView[], nextCursor }
GET    /api/users/:username/products    ?limit&cursor                      200 { items, nextCursor }  403 PRIVATE_ACCOUNT · 404

PostView += product: { title, priceCents, currency, isSold } | null
Profile  += isSeller
PostLook (дар паём) += product: { title, priceCents, currency } | null
```

## Files

- **Нав, сервер:** `backend/src/modules/products/{products.routes,products.schema,products.service}.ts`, як migration, `backend/tests/products.test.ts`.
- **Нав, сайт:** `frontend/src/features/shop/` (`api.ts`, `product-form.tsx`, `new-product-page.tsx`, `edit-product-page.tsx`, `product-info.tsx`, `price.ts`, `seller-switch.tsx`, тестҳо), `frontend/src/app/(site)/shop/`, `frontend/src/locales/{tg,ru,en}/shop.json`.
- **Тағйир, сервер:** `schema.prisma`, `app.ts`, `core/access.ts`, `posts.service.ts`, `feed.service.ts`, `reels.service.ts`, `search.service.ts`, `reposts.service.ts`, `messages.service.ts`, `users` (профил), `me.routes.ts`.
- **Тағйир, сайт:** `feed/feed.tsx`, `post/{api.ts,post-card.tsx,post-grid.tsx,owner-actions.tsx,post-actions.tsx}`, `profile/{profile-page.tsx,use-profile.ts}`, `messages/message-content.tsx`, саҳифаи танзимот, `README.md`.
- **Ҳуҷҷат:** `docs/adr/0008-product-is-a-post.md`.

## Tasks

- [x] T1 — База ва сервери мол: фрӯшанда, эҷод, таҳрир, «фрӯхта шуд», нест кардан · AC: 034-AC1, 034-AC2, 034-AC3, 034-AC4, 034-AC5 · files: backend/prisma/, backend/src/modules/products/, backend/tests/products.test.ts
- [x] T2 — Рӯйхатҳо: таби профил, тавсияҳо, ҷудоӣ аз постҳо, блок, паём · AC: 034-AC6, 034-AC7, 034-AC8, 034-AC9, 034-AC11, 034-AC12 · files: backend/src/core/access.ts, backend/src/modules/, backend/tests/products.test.ts
- [x] T3 — Сайт: танзими фрӯшанда, формаи мол, таҳрир, саҳифаи мол · AC: 034-AC1, 034-AC2, 034-AC3, 034-AC4, 034-AC5, 034-AC10, 034-AC11, 034-AC12 · files: frontend/src/features/shop/, frontend/src/app/(site)/shop/, frontend/src/features/post/
- [x] T4 — Сайт: таби «Мағоза», мол дар лента ва дар паём · AC: 034-AC6, 034-AC8, 034-AC10, 034-AC12 · files: frontend/src/features/feed/, frontend/src/features/profile/, frontend/src/features/messages/
- [ ] T5 — Роҳ дар браузер, README, ADR, evidence · AC: 034-AC13 · files: README.md, docs/adr/0008-product-is-a-post.md, changes/034-shop/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 034-AC1 | T1, T3 | тест `[034-AC1] …`: фаъол, хомӯш, баргардондан |
| 034-AC2 | T1, T3 | тест `[034-AC2] …`; браузер |
| 034-AC3 | T1, T3 | тест `[034-AC3] …`: ҳар ҳад, видео, файли бегона |
| 034-AC4 | T1, T3 | тест `[034-AC4] …`: соҳиб ва бегона |
| 034-AC5 | T1, T3 | тест `[034-AC5] …` |
| 034-AC6 | T2, T4 | тест `[034-AC6] …`: аккаунти пӯшида; браузер |
| 034-AC7 | T2 | тест `[034-AC7] …`, барои ҳар рӯйхат |
| 034-AC8 | T2, T4 | тест `[034-AC8] …`: 0, 4, 5 ва 11 пост; браузер |
| 034-AC9 | T2 | тест `[034-AC9] …`, барои ҳар истисно |
| 034-AC10 | T3, T4 | тест `[034-AC10] …`; браузер |
| 034-AC11 | T2, T3 | тест `[034-AC11] …`: like, коммент, захира, шикоят |
| 034-AC12 | T2, T3, T4 | тест `[034-AC12] …` |
| 034-AC13 | T5 | тест `[034-AC13] …` (клавиатура); браузер 360 ва 1280 px |

Must NOT: ҳамаи тестҳои пештара бе тағйири маъно мегузаранд; дар базаи нав нарх `Int` аст; дар ҷавоби мол `email` ва `phone` нест.

## Risks

- **Рӯйхати фаромӯшшуда.** Агар ягон рӯйхат `onlyPosts`-ро нагирад, мол дар он мебарояд. Барои ҳамин AC7 барои ҳар рӯйхат тести алоҳида дорад.
- **Вақт.** Намоиш имрӯз соати 18:00 аст. Баъди 16:00 merge тавсия намешавад.
- **Render.** Мағоза дар сайти зинда танҳо баъди Manual Deploy-и Амрулло кор мекунад. То он вақт сайти нав бо сервери кӯҳна набояд вайрон шавад: бе майдонҳои нав мағоза пинҳон аст.
- **033 ва 032** `messages.service.ts` ва `schema.prisma`-ро низ тағйир медиҳанд. Кӣ дуюм merge шавад, `main`-ро ба шохааш мегирад.

## Log
- 2026-12-26 — сохта шуд.
- 2026-12-26 — Ормон тасдиқ кард («approve»), бо ҳамаи пешниҳодҳои `[ASSUMPTION]`.

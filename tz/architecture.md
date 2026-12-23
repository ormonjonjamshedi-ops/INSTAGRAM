# Меъмории Lahza

- Ҳолат: тасдиқшуда (Ормон, 2026-12-23)
- Сана: 2026-12-23
- Барои: Ормон, Муҳаммадалӣ, Амрулло ва агентҳои AI
- Асос: [TZ.md](TZ.md) (`R-NNN`), [features.md](features.md) ва [discovery.md](discovery.md) (`Q-NNN`). Агар ин файл ба ТЗ зид бошад, ТЗ дуруст аст.

Ин файл мегӯяд, ки код дар куҷо меистад, қисмҳо бо ҳам чӣ хел гап мезананд ва кӣ барои чӣ масъул аст. Агар код ва ин файл мувофиқ набошанд, яке аз онҳо дар ҳамон PR ислоҳ мешавад.

Интихобҳои `A-NN` дар discovery набуданд. Онҳо қарорҳои техникии тасдиқшуда мебошанд ва дар [қисми 13](#13-қарорҳои-техникӣ) ҷамъ шудаанд.

## 1. Расми умумӣ

```mermaid
flowchart LR
  B["Браузер<br/>React, фишурдани файл"] -->|"HTTPS, як домен"| V["Vercel<br/>файлҳои сайт"]
  V -->|"/api/* равона мешавад"| R["Render<br/>Node.js API"]
  R -->|Prisma| P[("PostgreSQL<br/>додаҳо ва файлҳо")]
```

- **Сайт** (`frontend`) экранро нишон медиҳад ва файлҳоро пеш аз фиристодан мефишурад (Q-062).
- **Сервер** (`backend`) ягона ҷое аст, ки ҳуқуқро месанҷад ва ба база менависад.
- **База** ҳамаи додаҳо ва худи файлҳои сурату видеоро нигоҳ медорад (Q-047).
- Браузер ба Render рост намеравад. Он ба `/api` дар домени Vercel муроҷиат мекунад, Vercel дархостро ба Render мегузаронад. Бо ин cookie дар ҳамон домен мемонад (A-01, [ADR-0002](../docs/adr/0002-api-through-vercel.md)).

## 2. Технологияҳо

| Қисм | Технология | Асос |
|---|---|---|
| Забон | TypeScript, `strict: true` | Q-069 |
| Сайт | React, Vite | Q-015, A-02 |
| Саҳифаҳо | React Router | A-02 |
| Додаҳои сервер дар сайт | TanStack Query | A-02 |
| Намуд | Tailwind CSS, рангҳо бо CSS variables | A-02 |
| Се забон | i18next, react-i18next | Q-064, A-02 |
| Фишурдани видео | Mediabunny (WebCodecs) | Q-062, A-03 |
| Сервер | Node.js, Express | Q-015, A-02 |
| Санҷиши вуруд | Zod | A-02 |
| База | PostgreSQL, Prisma | Q-018, Q-070 |
| Тест | Vitest, Supertest | Q-096, A-02 |
| Нашр | Vercel (сайт), Render (сервер ва база), танҳо ройгон | Q-061, Q-097 |

Версияҳо дақиқ навишта мешаванд. TypeScript 6.0 ва Prisma 7.10.1 мебошанд, на навтаринашон (сабаб дар [ADR-0001](../docs/adr/0001-workspaces-and-stack.md)). Китобхонаи нав танҳо бо розигии Ормон илова мешавад. `package-lock.json` ҳатман commit мешавад.

## 3. Папкаҳо

Як репозиторий, ду барнома (Q-068), як `package-lock.json` ([ADR-0001](../docs/adr/0001-workspaces-and-stack.md)).

```text
package.json               npm workspaces ва фармонҳои умумӣ: dev, typecheck, lint, test, build
backend/
  prisma/
    schema.prisma          ҳамаи ҷадвалҳо
    migrations/
  src/
    app.ts                 Express ва пайвасти модулҳо
    server.ts              оғози сервер
    core/                  config, prisma, errors, auth middleware, access
    modules/
      auth/ users/ saves/                 Ормон
      posts/ media/ comments/             Муҳаммадалӣ
      follows/ feed/ likes/ reposts/      Амрулло
  tests/                   тестҳо, як файл барои ҳар модул
frontend/
  src/
    app/                   router, providers, layout
    shared/
      api/                 client.ts, types.ts
      ui/                  Button, Avatar, Modal, Spinner
      lib/
    features/
      auth/ profile/ comments/ saves/
      post/ media/ share/
      follow/ feed/ likes/ reposts/
    locales/
      tg/ ru/ en/          дар ҳар кадом як JSON барои ҳар функсия
tz/                        талабот ва меъморӣ
changes/  specs/           spec, план ва ҳолати система (docs/WORKFLOW.md)
```

Ҳар модули сервер чунин аст:

```text
modules/likes/
  likes.routes.ts      суроғаҳо
  likes.schema.ts      Zod: вуруд чӣ хел бошад
  likes.service.ts     қоидаҳо ва Prisma
```

Қоидаҳо:

1. `routes` танҳо вурудро месанҷад, `service`-ро даъват мекунад ва ҷавоб медиҳад. Қоидаи маҳсулот танҳо дар `service` аст.
2. Модул ба файлҳои дохилии модули дигар даст намезанад. Он танҳо функсияи `service`-и онро даъват мекунад.
3. Дар `core` ва `shared` танҳо чизе меистад, ки ду ё зиёда модул истифода мебарад.
4. Функсияи сайт аз `shared` мегирад. Пайвасти функсияҳо дар саҳифаҳо мешавад.

> Диққат, Windows: папкаи ҳозира `BACKEND` аст. Git дар Windows тағйири танҳо ҳарфи калонро намебинад. Аввал `git mv BACKEND tmp`, баъд `git mv tmp backend` кунед.

## 4. Масъулон

Мувофиқи Q-060. Ҳар кас функсияи худро пурра месозад: сервер, экран, тест ва матн дар се забон (Q-016).

| Масъул | Сервер | Сайт |
|---|---|---|
| Ормон | `core`, `auth`, `users`, `saves`, схемаи база | бақайдгирӣ, даромадан, профил, танзимот, захира, `app`, `shared` |
| Муҳаммадалӣ | `posts`, `media`, `comments` | сохтан ва таҳрири пост, фишурдан, саҳифаи пост, карусел, мубодила, комментҳо (Q-140) |
| Амрулло | `follows`, `feed`, `likes`, `reposts`, `core/access` | лента, панҷ тугмаи зери пост, махфияти аккаунт, тугмаи follow, дархостҳо, ёфтани дӯстон, like, репост |

`core/access`-ро Амрулло дар функсияи 006 месозад. Истиснои захираро Ормон дар 010, истиснои репостро Амрулло дар 011 илова мекунад.

Файлҳои умумӣ, ки бе розигии Ормон иваз намешаванд: `schema.prisma`, `core/`, `shared/`, `app.ts`, `app/`.

## 5. Базаи додаҳо

Ормон ҳамаи ҷадвалҳои мавҷи 1-ро бо як migration месозад (Q-067). Баъди сохта шудани `backend/prisma/schema.prisma` ҳамон файл сарчашмаи асосӣ мешавад ва нусхаи поён нест карда мешавад.

```prisma
enum Role {
  USER
  ADMIN
}

enum FollowStatus {
  PENDING
  ACCEPTED
}

enum MediaKind {
  IMAGE
  VIDEO
}

model User {
  id               String    @id @default(uuid())
  fullName         String
  username         String    @unique
  email            String    @unique
  phone            String    @unique
  passwordHash     String
  bio              String    @default("")
  birthDate        DateTime? @db.Date
  phoneVisible     Boolean   @default(false)
  isPrivate        Boolean   @default(false)
  role             Role      @default(USER)
  bannedAt         DateTime?
  failedLoginCount Int       @default(0)
  lockedUntil      DateTime?
  createdAt        DateTime  @default(now())

  avatarId String? @unique
  avatar   Media?  @relation("Avatar", fields: [avatarId], references: [id], onDelete: SetNull)

  sessions     Session[]
  media        Media[]       @relation("MediaOwner")
  posts        Post[]
  comments     Comment[]
  postLikes    PostLike[]
  commentLikes CommentLike[]
  savedPosts   SavedPost[]
  reposts      Repost[]
  following    Follow[]      @relation("Follower")
  followers    Follow[]      @relation("Target")
}

model Session {
  tokenHash String   @id
  userId    String
  expiresAt DateTime
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
}

model Follow {
  followerId String
  targetId   String
  status     FollowStatus
  createdAt  DateTime     @default(now())
  follower   User         @relation("Follower", fields: [followerId], references: [id], onDelete: Cascade)
  target     User         @relation("Target", fields: [targetId], references: [id], onDelete: Cascade)

  @@id([followerId, targetId])
  @@index([targetId, status])
}

model Post {
  id        String    @id @default(uuid())
  authorId  String
  caption   String    @default("")
  createdAt DateTime  @default(now())
  editedAt  DateTime?
  author    User      @relation(fields: [authorId], references: [id], onDelete: Cascade)

  media    Media[]
  hashtags PostHashtag[]
  comments Comment[]
  likes    PostLike[]
  saves    SavedPost[]
  reposts  Repost[]

  @@index([authorId, createdAt])
  @@index([createdAt, id])
}

model Media {
  id          String    @id @default(uuid())
  ownerId     String
  postId      String?
  position    Int       @default(0)
  kind        MediaKind
  mimeType    String
  sizeBytes   Int
  width       Int
  height      Int
  durationSec Float?
  createdAt   DateTime  @default(now())
  owner       User      @relation("MediaOwner", fields: [ownerId], references: [id], onDelete: Cascade)
  post        Post?     @relation(fields: [postId], references: [id], onDelete: Cascade)
  avatarOf    User?     @relation("Avatar")
  blob        MediaBlob?

  @@index([postId, position])
  @@index([ownerId])
}

model MediaBlob {
  mediaId String @id
  data    Bytes
  media   Media  @relation(fields: [mediaId], references: [id], onDelete: Cascade)
}

model Hashtag {
  id    String        @id @default(uuid())
  name  String        @unique
  posts PostHashtag[]
}

model PostHashtag {
  postId    String
  hashtagId String
  post      Post    @relation(fields: [postId], references: [id], onDelete: Cascade)
  hashtag   Hashtag @relation(fields: [hashtagId], references: [id], onDelete: Cascade)

  @@id([postId, hashtagId])
  @@index([hashtagId])
}

model Comment {
  id        String    @id @default(uuid())
  postId    String
  authorId  String
  parentId  String?
  text      String
  createdAt DateTime  @default(now())
  post      Post      @relation(fields: [postId], references: [id], onDelete: Cascade)
  author    User      @relation(fields: [authorId], references: [id], onDelete: Cascade)
  parent    Comment?  @relation("Replies", fields: [parentId], references: [id], onDelete: Cascade)
  replies   Comment[] @relation("Replies")
  likes     CommentLike[]

  @@index([postId, createdAt])
  @@index([parentId])
}

model PostLike {
  userId    String
  postId    String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  post      Post     @relation(fields: [postId], references: [id], onDelete: Cascade)

  @@id([userId, postId])
  @@index([postId])
}

model CommentLike {
  userId    String
  commentId String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  comment   Comment  @relation(fields: [commentId], references: [id], onDelete: Cascade)

  @@id([userId, commentId])
  @@index([commentId])
}

model SavedPost {
  userId      String
  postId      String
  keepVisible Boolean  @default(false)
  createdAt   DateTime @default(now())
  user        User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  post        Post     @relation(fields: [postId], references: [id], onDelete: Cascade)

  @@id([userId, postId])
  @@index([postId])
}

model Repost {
  id        String   @id @default(uuid())
  userId    String
  postId    String
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  post      Post     @relation(fields: [postId], references: [id], onDelete: Cascade)

  @@unique([userId, postId])
  @@index([postId])
  @@index([userId, createdAt])
}
```

Чаро маҳз ҳамин хел:

- **`MediaBlob` алоҳида аст**, то рӯйхати постҳо байтҳои файлро аз база накашад. `data` танҳо дар модули `media` хонда мешавад.
- **`onDelete: Cascade`** қоидаҳои нест карданро иҷро мекунад: пост аз захира ва репост гум мешавад (Q-098), коммент бо ҷавобҳояш меравад (Q-056), аккаунт бо постҳо, комментҳо ва like-ҳояш нест мешавад (Q-091).
- **Калидҳои ягона** намегузоранд, ки як корбар ду бор like, follow, захира ё репост кунад, ҳатто агар ду бор зуд пахш кунад.
- **Шумораҳо** (like, коммент, обуначӣ) ҳар бор ҳисоб мешаванд. Барои 10 корбар (Q-095) ин кофист.
- Email ва username пеш аз сабт ба ҳарфи хурд, телефон ба шакли `+992...` оварда мешаванд.

## 6. Кӣ чиро мебинад

Ин қисми муҳимтарин аст. Ҳама модулҳо ҳамин функсияҳоро аз `core/access` истифода мебаранд ва **санҷиши худро наменависанд**:

```ts
canViewContent(viewerId, ownerId): Promise<boolean>
canViewPost(viewerId, postId): Promise<boolean>
```

**`canViewContent`** `true` аст, агар бинанда худи соҳиб бошад, ё аккаунт кушода бошад, ё бинанда follow-и `ACCEPTED` дошта бошад. `PENDING` ҳуқуқ намедиҳад.

**`canViewPost`** `true` аст, агар яке аз инҳо дуруст бошад:

1. `canViewContent(бинанда, муаллиф)`;
2. бинанда постро захира кардааст ва `keepVisible = true`;
3. касе постро репост кардааст ва `canViewContent(бинанда, репосткунанда)`.

Бандҳои 2 ва 3 истиснои Q-099 мебошанд. Онҳо чунин кор мекунанд:

- Ҳар дафъае, ки аккаунт аз кушода ба пӯшида мегузарад (Q-133), дар ҳамон transaction барои ҳамаи захираҳои мавҷудаи постҳои он `keepVisible = true` мешавад.
- Репости нави пости аккаунти пӯшида манъ аст (Q-059), бекор кардани репости кӯҳна мумкин (Q-130). Пас ҳар репости мавҷуда пеш аз пӯшида шудан сохта шудааст ва майдони иловагӣ лозим нест.

| Чиз | Бегона, аккаунти кушода | Бегона, аккаунти пӯшида | Обуначии қабулшуда |
|---|---|---|---|
| Ном, сурат, bio, шумораҳо | ҳа | ҳа | ҳа |
| Постҳо, репостҳо, рӯйхати обуначиён ва обунаҳо | ҳа | не | ҳа |
| Телефон, агар `phoneVisible` | ҳа | не | ҳа |
| Email, санаи таваллуд | не | не | не |
| Захирашуда | не | не | не |

Асос: Q-025, Q-033, Q-074, Q-119, Q-129. Email-ро танҳо соҳиб мебинад (A-04).

Пости пинҳон ва пости нестшуда ҳарду `404` медиҳанд, то бегона надонад, ки пост вуҷуд дорад. Дар сайт барои ҳарду як экран «Саҳифа дастрас нест» мебарояд (R-034). Профили пӯшида `200` бо `canViewContent: false` медиҳад.

## 7. Қоидаҳои API

Ҳама суроғаҳо бо `/api` сар мешаванд. Ғайр аз `register`, `login` ва `health` ҳама даромаданро талаб мекунанд (Q-093).

- **Вуруд ва хориҷ:** JSON, номҳо `camelCase`, вақт ISO 8601 дар UTC. Танҳо боркунии файл байтҳоро мефиристад.
- **Рӯйхат:** `?cursor=...&limit=10`, ҷавоб `{ "items": [], "nextCursor": null }`.
- **Фаъолу ғайрифаъол:** `PUT` мемонад, `DELETE` мегирад. Такрори дархост хато намедиҳад.
- **Хато:** сервер матн не, рамз медиҳад. Сайт онро тарҷума мекунад.

```json
{ "error": { "code": "VALIDATION_ERROR", "fields": { "username": "USERNAME_TAKEN" } } }
```

| Статус | Кай |
|---|---|
| 400 | Вуруд нодуруст |
| 401 | Надаромадааст ё сессия гузашт |
| 403 | Объектро мебинад, вале ҳуқуқи ин амалро надорад |
| 404 | Нест ё пинҳон |
| 409 | Банд аст, масалан username |
| 413 / 415 | Файл калон / намуди файл нодуруст |
| 423 | Аккаунт баъди 5 хато 15 дақиқа баста |
| 500 | Хатои сервер, бе тафсилот дар ҷавоб |

### Суроғаҳои мавҷи 1

| Масъул | Суроға | Кор |
|---|---|---|
| Ормон | `GET /health` | Санҷиш ва бедор кардани сервер |
| Ормон | `POST /auth/register`, `/auth/login`, `/auth/logout` | Аккаунт ва сессия |
| Ормон | `POST /auth/password` | Иваз бо пароли кӯҳна (Q-022) |
| Ормон | `GET /me`, `PATCH /me`, `DELETE /me` | Худам; таҳрир, аз ҷумла телефон, вале на email (Q-137); нест кардан бо парол (Q-107) |
| Ормон | `GET /users/:username` | Профил |
| Ормон | `GET /me/saved` | Захирашуда |
| Ормон | `PUT, DELETE /posts/:id/save` | Захира |
| Муҳаммадалӣ | `GET, POST /posts/:id/comments` | Комментҳо; `parentId` барои ҷавоб |
| Муҳаммадалӣ | `GET /comments/:id/replies` | Ҷавобҳо |
| Муҳаммадалӣ | `DELETE /comments/:id` | Нависанда ё соҳиби пост (Q-055) |
| Муҳаммадалӣ | `PUT, DELETE /comments/:id/like` | Like ба коммент |
| Муҳаммадалӣ | `POST /media` | Боркунии як файл |
| Муҳаммадалӣ | `GET /media/:id` | Худи файл |
| Муҳаммадалӣ | `GET /users/:username/posts` | Таби постҳои профил |
| Муҳаммадалӣ | `POST /posts` | `{ caption, mediaIds }` |
| Муҳаммадалӣ | `GET, PATCH, DELETE /posts/:id` | Дидан; таҳрир ва нест кардан танҳо соҳиб |
| Амрулло | `PUT /me/privacy` | Кушода ё пӯшида кардани аккаунт (R-017) |
| Амрулло | `PUT, DELETE /users/:id/follow` | Follow ё дархост; бекор кардан |
| Амрулло | `GET /users/:username/followers`, `/following` | Рӯйхатҳо |
| Амрулло | `DELETE /me/followers/:userId` | Нест кардани обуначӣ (Q-035) |
| Амрулло | `GET /me/follow-requests` | Дархостҳо ва шумораи онҳо |
| Амрулло | `POST /me/follow-requests/:userId/accept`, `/reject` | Қабул, рад |
| Амрулло | `GET /users/suggestions` | Ёфтани дӯстон (Q-027); қисми рост бо `limit=5` (R-047) |
| Амрулло | `GET /feed` | Лента |
| Амрулло | `PUT, DELETE /posts/:id/like` | Like |
| Амрулло | `PUT, DELETE /posts/:id/repost` | Репост |
| Амрулло | `GET /users/:username/reposts` | Таби репостҳо |

Маҳдудияти матн дар Zod: caption 2200, коммент 500, bio 150 аломат (Q-112). Hashtag аз худи caption ҷудо карда мешавад (Q-121).

`/users/suggestions` пеш аз `/users/:username` пайваст мешавад, ва `suggestions` username шуда наметавонад.

Намуди умумии пост, ки лента, профил ва саҳифаи пост якхела мегиранд (`shared/api/types.ts`):

```ts
type UserCard = { id: string; username: string; fullName: string; avatarUrl: string | null };

type PostView = {
  id: string;
  author: UserCard;
  caption: string;
  hashtags: string[];
  media: { id: string; kind: "IMAGE" | "VIDEO"; url: string; width: number; height: number }[];
  createdAt: string;
  editedAt: string | null;
  counts: { likes: number; comments: number; reposts: number };
  viewer: { liked: boolean; saved: boolean; reposted: boolean; canRepost: boolean; isOwner: boolean };
};

type FeedItem = {
  key: string;
  section: "following" | "suggested";
  repostedBy: UserCard | null;
  post: PostView;
};
```

`PostView`-ро танҳо як функсия дар модули `posts` месозад: `toPostViews(viewerId, postIds)`. Лента, профил, захира ва репост ҳамонро даъват мекунанд. Он ҳуқуқро намесанҷад, даъваткунанда пеш аз он месанҷад.

## 8. Ҷараёнҳои асосӣ

### Даромадан

1. Сервер email-ро меёбад ва `lockedUntil`-ро месанҷад.
2. Пароли нодуруст `failedLoginCount`-ро зиёд мекунад. Баъди панҷум даромадан 15 дақиқа баста мешавад (Q-094). Ҳисоб дар база аст, пас хоби сервер онро гум намекунад.
3. Пароли дуруст ҳисобро сифр мекунад ва сессияи 7-рӯза месозад (Q-023).
4. Токени тасодуфӣ ба cookie меравад, дар база танҳо hash-и SHA-256 мемонад.

Cookie: `HttpOnly; Secure; SameSite=Lax; Path=/`, дар `localhost` бе `Secure`. Парол бо `scrypt`-и дохилии Node.js ва salt-и алоҳида hash мешавад. Иваз кардани парол сессияҳои дигарро қатъ мекунад.

Меҳмон бо линки пост ба `/login?next=/p/<id>` меравад ва баъди даромадан худи постро мебинад. `next` танҳо роҳи дохилии сайт буда метавонад.

### Нашри пост: ҳама ё ҳеҷ

```mermaid
sequenceDiagram
  participant B as Браузер
  participant S as Сервер
  participant D as База
  B->>B: Санҷидан ва фишурдани файлҳо
  loop ҳар файл, як-як
    B->>S: POST /api/media
    S->>D: Media бе postId ва MediaBlob
    S-->>B: mediaId
  end
  B->>S: POST /api/posts (caption, mediaIds)
  S->>D: Як transaction: Post, hashtag, пайвасти файлҳо
  S-->>B: PostView
```

- То қадами охир ҳеҷ кас постро намебинад (Q-042). Дар хато матн ва файлҳои боршуда дар форма мемонанд, «Аз нав» танҳо файлҳои боқимондаро мефиристад.
- Сервер месанҷад: 1–10 файл, ҳамаашон аз они ҳамин корбар ва ба ҷои дигар пайваст нестанд.
- Таҳрир `mediaIds`-и пурраро бо тартиби нав мефиристад. Файлҳои партофташуда дар ҳамон transaction нест мешаванд (Q-041).
- Файлҳои бе пост ва бе аватар, ки аз 24 соат кӯҳнаанд, ҳангоми оғози сервер ва ҳар соат тоза мешаванд.

### Файлҳо

| | Сурат | Видео |
|---|---|---|
| Корбар интихоб мекунад | JPG, PNG, WebP, то 10 МБ (Q-049) | MP4, WebM, MOV, то 30 сония, то 50 МБ (Q-062, Q-120) |
| Браузер месозад | WebP ё JPEG, тарафи дароз то 1440 px | MP4 (H.264, AAC), 720p, тахминан 2 Мбит/с |
| Сервер қабул мекунад (A-05) | то 3 МБ | то 15 МБ |

- `POST /media` файлро ҳамчун бадани дархост мегирад. Андоза ва давомнокӣ дар query меоянд.
- Сервер намудро аз байтҳои аввали файл муайян мекунад, на аз ном ё `Content-Type`.
- Давомнокии видеоро танҳо браузер месанҷад. Сервер ба рақами он бовар мекунад, ҳимояи воқеӣ маҳдудияти ҳаҷм аст.
- `GET /media/:id` ҳар бор ҳуқуқро месанҷад: файли пост бо `canViewPost`, аватар барои ҳар корбари даромада, файли бепост танҳо барои соҳиб.
- Ҷавоб `Cache-Control: private, no-cache` ва `ETag` дорад. Браузер файлро нигоҳ медорад, вале ҳуқуқ ҳар бор санҷида мешавад.
- Барои видео `Range` (`206`) дастгирӣ мешавад, вагарна Safari онро нишон намедиҳад. Қисм бо `substring` аз база хонда мешавад. Барои ин дар migration илова кунед:

```sql
ALTER TABLE "MediaBlob" ALTER COLUMN "data" SET STORAGE EXTERNAL;
```

База 1 ГБ аст. Видеои 30-сония тахминан 8 МБ мешавад, яъне ҳамагӣ қариб 100 видео ҷой мегирад.

### Лента

Ду қисм паси ҳам, ҳарду аз нав ба кӯҳна, 10-тоӣ (Q-050, Q-053):

1. `following`: постҳо ва репостҳои худам ва обунаҳои `ACCEPTED`. Репост бо вақти репост ҷой мегирад. Як пост дар тамоми лента танҳо як бор мебарояд (Q-117): агар он ҳам пост ва ҳам репост бошад, худи пост мемонад, агар танҳо репостҳо бошанд, навтаринаш (Q-131).
2. `suggested`: постҳои аккаунтҳои кушода, ки ман онҳоро follow накардаам (Q-051, Q-052), ба ҷуз постҳое, ки дар қисми 1 чун репост ҳастанд.

`cursor` қисм, вақт ва `id`-и охиринро дорад. Агар дар қисми 1 камтар аз 10 монад, саҳифа аз қисми 2 пур мешавад. Корбари бе обуна ва бе пост худкор аз қисми 2 сар мекунад.

### Follow

- Аккаунти кушода: дарҳол `ACCEPTED`. Пӯшида: `PENDING`.
- Рад кардан ва бекор кардан сатрро нест мекунанд.
- Кушода шудани аккаунт дархостҳоро худкор қабул намекунад (Q-034).
- Худро follow кардан манъ аст.

### Комментҳо

Ҷавобҳо як сатҳ доранд. Ҷавоб ба ҷавоб ба ҳамон комменти асосӣ пайваст мешавад (Q-122).

## 9. Сайт

| Роҳ | Саҳифа | Масъул |
|---|---|---|
| `/login`, `/register` | Даромадан ва бақайдгирӣ | Ормон |
| `/welcome/photo` | Сурати профил | Ормон |
| `/welcome/friends` | Ёфтани дӯстон | Амрулло |
| `/` | Лента | Амрулло |
| `/requests` | Дархостҳо | Амрулло |
| `/create`, `/p/:id/edit` | Сохтан ва таҳрири пост | Муҳаммадалӣ |
| `/p/:id` | Саҳифаи пост | Муҳаммадалӣ |
| `/u/:username` | Профил: Постҳо, Репостҳо, Захирашуда | Ормон |
| `/settings/profile`, `/settings/account` | Таҳрири профил; парол, нест кардан | Ормон |

- **Додаҳо:** ҳар дархост аз `shared/api/client.ts` ва TanStack Query мегузарад. `fetch` дар компонент навишта намешавад.
- **Калидҳои cache:** `["me"]`, `["feed"]`, `["post", id]`, `["comments", postId]`, `["user", username, "posts"]`. Баъди like, захира ё репост ҳамаи ҷойҳои ҳамон пост нав мешаванд.
- **Матн:** ҳар матни экран калиди тарҷума аст ва дар `tg`, `ru`, `en` ҳаст. Забони аввал тоҷикӣ (Q-113).
- **Мавзӯъ:** рангҳо танҳо аз variables (`--bg`, `--text`, `--border`, `--accent`). Ранги рост, масалан `#fff`, дар компонент манъ аст, вагарна реҷаи торик вайрон мешавад. Аввал намуди равшан (Q-113).
- **Намуд:** аввал компютер (Q-063): меню дар чап, мӯҳтаво дар марказ, тавсияҳо дар рост (Q-074).
- **Ҳолатҳо:** ҳар экран чор ҳолат дорад: боркунӣ, холӣ, хато бо «Аз нав», тайёр. Агар сервер хобида бошад, паёми «Сервер бедор мешавад» мебарояд.

## 10. Бехатарӣ

1. Корбар танҳо аз сессия муайян мешавад. `userId`-и фиристодаи браузер ҳеҷ гоҳ ҳамчун «ман» қабул намешавад.
2. Ҳуқуқ дар сервер санҷида мешавад. Пинҳон кардани тугма ҳимоя нест.
3. Барои `POST`, `PUT`, `PATCH`, `DELETE` сарлавҳаи `Origin` бояд ба `APP_ORIGIN` баробар бошад (ҳимоя аз CSRF).
4. Ҳар вуруд аз Zod мегузарад. Майдони номаълум, масалан `role`, қабул намешавад.
5. `passwordHash`, `failedLoginCount` ва email-и дигарон ба ҷавоб намебароянд. Объекти Prisma рост фиристода намешавад, майдонҳо бо `select` интихоб мешаванд.
6. Парол, cookie ва маълумоти шахсӣ дар log навишта намешаванд.
7. `.env` ҳеҷ гоҳ commit намешавад. Номи танзимҳо бе қиматҳои воқеӣ дар `README.md` навишта мешавад.

## 11. Танзим, тест ва нашр

| Тағйирёбанда (`backend/.env`) | Маъно |
|---|---|
| `DATABASE_URL` | Пайвасти PostgreSQL |
| `TEST_DATABASE_URL` | Базаи алоҳида барои тест, танҳо дар компютер |
| `APP_ORIGIN` | Суроғаи сайт, масалан `http://localhost:5173` |
| `PORT` | Порти сервер |

**Дар компютер:** Vite `/api`-ро ба `http://localhost:3000` мегузаронад, мисли Vercel. Ҳар аъзо базаи маҳаллии худро дорад.

**Vercel:** папкаи асосӣ `frontend`, файли `frontend/vercel.json`:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://RENDER-HOST/api/:path*" },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

**Render:** танзим дар `render.yaml`, фармонҳо аз решаи репозиторий. Пеш аз оғози сервер `prisma migrate deploy` тавассути скрипте иҷро мешавад, ки суроға ва номи базаро аз қайдҳо мегирад ([ADR-0003](../docs/adr/0003-one-migration-at-start.md)). Дар нашр ҳеҷ гоҳ `prisma migrate dev` ё `db push` истифода намешавад.

**Тест:** барои ҳар талаботи мавҷи 1 тести сервер ҳаст (Q-096). Тест дархости HTTP мефиристад ва базаи воқеии тестиро истифода мебарад. Номи тест рақами меъёрро дорад: `[NNN-ACn] …`. Ҳар модул ҳадди ақал инро месанҷад: роҳи дуруст, бе даромадан `401`, ҳуқуқи бегона, аккаунти пӯшида, такрори дархост.

**Маҳдудиятҳои маълум:** сервери ройгон баъди 15 дақиқа хоб меравад, базаи ройгон 30 рӯз кор мекунад (Q-097). Пеш аз намоиш сайтро якчанд дақиқа пештар кушоед.

## 12. Тартиби кор

| Сана | Ормон | Муҳаммадалӣ | Амрулло |
|---|---|---|---|
| 23 | Каркас, схема, даромадан, нашри холӣ | Экранҳо бо додаҳои сохта, санҷиши фишурдан | Экранҳо бо додаҳои сохта |
| 24 | Профил, танзимот | `media`, `posts`, саҳифаи пост | `follows`, `core/access`, дархостҳо, like |
| 25 | Захира, нест кардани аккаунт | Таҳрир, карусел, мубодила, коммент | Лента, репост, ёфтани дӯстон |
| 26 | Санҷиши пурра дар Vercel ва Render, ислоҳи хатоҳо | ҳамон | ҳамон |

Рӯзи 23 бо файли 15 МБ **санҷидан ҳатмист**, ки боркунӣ тавассути Vercel то Render мегузарад. Агар нагузарад, файл ба қисмҳо тақсим мешавад. Инро рӯзи охир фаҳмидан дер аст.

**Git (Q-066):** барои ҳар функсия шоха аз `main`, бо номи `work/…` ё `fix/…`, масалан `work/008-likes`. Код танҳо баъди тасдиқи план навишта мешавад. Ба `main` танҳо Ормон merge мекунад.

PR тайёр аст, агар:

- [ ] тестҳо ва санҷиши TypeScript бе хато гузаранд;
- [ ] ҳуқуқ бо `core/access` санҷида шавад;
- [ ] матнҳо дар се забон ва экран дар ду мавзӯъ дуруст бошанд;
- [ ] чор ҳолати экран бошад;
- [ ] муаллиф ҳар сатри кодро шарҳ дода тавонад (Q-004).

Агар вақт нарасад, аввал репост ва фишурдани видео ба мавҷи 2 мегузаранд (Q-109). Он гоҳ видеои MP4 то 15 МБ бе фишурдан қабул мешавад.

### Мавҷҳои баъдӣ

Ҳоло барои онҳо код навишта намешавад. Ҷойи онҳо чунин аст:

| Функсия | Чӣ хел илова мешавад |
|---|---|
| Stories | Модули `stories`, ҳамон `Media`; архив аз рӯи `createdAt` |
| Паёмҳо | `Conversation`, `ConversationMember`, `Message`. Аъзоён рӯйхатанд, то гурӯҳ баъдтар мумкин бошад (Q-079). `senderId` холӣ шуда метавонад, барои «Корбари нестшуда» (Q-091) |
| WebSocket | Браузер рост ба Render бо токени якдафъаинаи кӯтоҳмуддат, зеро ба равонакунии Vercel барои WebSocket такя намекунем |
| Ҷустуҷӯ, Explore | `User`, `Hashtag` ва шумораи like, бе ҷадвали нав |
| Reels | Филтри постҳое, ки танҳо як видео доранд (Q-086) |
| Огоҳиномаҳо | Модули `notifications` бо калиди ягона барои ҳар ҳодиса (Q-088) |
| Блок | Ҷадвали `Block`; санҷиш танҳо дар `core/access` илова мешавад |
| Админ | `role` аллакай ҳаст; манъ ҳамаи `Session`-ҳоро нест мекунад (Q-105) |

## 13. Қарорҳои техникӣ

Тасдиқи Ормон, 2026-12-23.

| № | Қарор | Сабаб |
|---|---|---|
| A-01 | `/api` тавассути Vercel ба Render меравад | Бе ин cookie аз домени дигар аст ва браузерҳо онро манъ карда метавонанд |
| A-02 | Vite, React Router, TanStack Query, Tailwind, i18next, Express, Zod, Vitest, Supertest | Маъмул, ҳуҷҷаташон зиёд, барои се рӯз мувофиқ |
| A-03 | Mediabunny барои видео | Аз имконияти худи браузер истифода мебарад, одатан аз ffmpeg.wasm тезтар. Дар Chrome ва Safari санҷида шавад |
| A-04 | Email-ро танҳо соҳиб мебинад (санаи таваллуд: Q-129) | Варианти бехатартар |
| A-05 | Баъди фишурдан: сурат то 3 МБ, видео то 15 МБ (Q-120) | База ҳамагӣ 1 ГБ |
| A-06 | Ҷавоб ба коммент танҳо як сатҳ | Q-122 |
| A-07 | Забони аввал тоҷикӣ | Q-113 |
| A-08 | Парол аз 8 то 128 аломат. Username 3–30 аломат: `a-z`, `0-9`, `.`, `_` | Q-110, Q-111; ҳадди болои 128 техникӣ аст |
| A-09 | Касе, ки постро аз рӯи истиснои Q-099 мебинад, like ва коммент ҳам монда метавонад | Q-115. Репост истисно аст (Q-059) |

Тағйири меъморӣ танҳо бо PR ва розигии Ормон аст (Q-108).

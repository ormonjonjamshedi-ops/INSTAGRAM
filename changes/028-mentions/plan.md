---
status: approved
change: "028"
spec: changes/028-mentions/spec.md
created: 2026-12-26
---

# 028 — План: @ном ба профил мебарад

## Approach

Танҳо сайт тағйир меёбад. Ҳоло `ReelCaption` функсияи хурди `withLinks` дорад, ки hashtag-ро линк мекунад. Онро ба як компоненти умумӣ `LinkedText` мебарорем, @номро илова мекунем ва дар се ҷо истифода мебарем: матни пост, матни reel ва матни коммент. Сервер, база ва китобхонаҳо бетағйир мемонанд.

## Decisions

- D1 — **`LinkedText`** матнро ба қисмҳо ҷудо мекунад ва барои @ном ва hashtag `<Link>` мегузорад. HTML аз матн ҳеҷ гоҳ сохта намешавад.
- D2 — **Қоидаи ном** ҳамон аст, ки сервер дорад: `a-z`, `0-9`, `.`, `_`, 3–30 аломат. Пеш аз `@` ҳарф, рақам, `_`, `.`, `-`, `+` ё `@` набояд бошад, пас email линк намешавад. Нуқтаҳои охир аз ном ҷудо мешаванд. Камбуд: номе, ки худаш бо нуқта тамом мешавад, аз матн кушода намешавад.
- D3 — **Сайт намепурсад, ки корбар ҳаст ё не.** Саҳифаи профил худаш барои корбари номавҷуд ва блоккарда як ҷавоб медиҳад (017), пас дархости зиёдатӣ ва ифшои маълумот нест.
- D4 — **Hashtag:** мисли пештара танҳо он калимаҳое, ки сервер дар `hashtags` додааст. Комментҳо чунин рӯйхат надоранд, пас дар онҳо hashtag матн мемонад.
- D5 — **Матни кӯтоҳшудаи reel** бо `…` тамом мешавад. Номи нимбурида линк намешавад, вагарна профили каси дигар кушода мешуд.
- D6 — **Равзанаи комментҳо** бо гузаштан ба саҳифаи дигар худаш пӯшида мешавад, мисли номи муаллифи коммент. Коди нав лозим нест, танҳо тест.

ADR лозим нест: қарори меъморӣ нест.

## Contracts

```tsx
// frontend/src/features/post/linked-text.tsx
export function LinkedText({ text, hashtags = [] }: { text: string; hashtags?: string[] })
```

## Files

- Нав: `frontend/src/features/post/linked-text.tsx`, `frontend/src/features/post/linked-text.test.tsx`
- Тағйир: `frontend/src/features/post/post-card.tsx`, `frontend/src/features/reels/reel-caption.tsx`, `frontend/src/features/comments/comment-item.tsx`

## Tasks

- [ ] T1 — `LinkedText` ва истифодааш дар пост, reel ва коммент · AC: 028-AC1, 028-AC2, 028-AC3, 028-AC4, 028-AC5 · files: frontend/src/features/post/linked-text.tsx, frontend/src/features/post/linked-text.test.tsx, frontend/src/features/post/post-card.tsx, frontend/src/features/reels/reel-caption.tsx, frontend/src/features/comments/comment-item.tsx
- [ ] T2 — Роҳ дар браузер (равшан, торик, 360 px), ҳамаи тестҳо, evidence · AC: 028-AC4, 028-AC5, 028-AC6 · files: changes/028-mentions/evidence.md

## Coverage matrix

| AC | Task | Proven by |
|---|---|---|
| 028-AC1 | T1 | тестҳои `[028-AC1]`: пост, reel, коммент, ҷавоб, ҳарфи калон |
| 028-AC2 | T1 | тест `[028-AC2]`: hashtag дар лента ва саҳифаи пост |
| 028-AC3 | T1 | тест `[028-AC3]`: email, номи кӯтоҳ ва дароз, ҳарфи кирилӣ, нуқтаи охир, номи нимбурида |
| 028-AC4 | T1, T2 | тест `[028-AC4]`: линк барои номи номавҷуд ҳам якхела; браузер: номавҷуд ва блоккарда |
| 028-AC5 | T1, T2 | тест `[028-AC5]`; браузер: равзанаи лента ва лавҳаи Reels |
| 028-AC6 | T2 | браузер: 360 px, равшан ва торик |

## Risks

- Сессияи `026-messages-look` дар паёмҳо кор мекунад, ин ҷо паём даст намехӯрад, пас бархӯрд интизор нест.
- Тестҳои пештара матни пост ё комментро пурра меҷӯянд. Агар дар онҳо `@` ё hashtag бошад, ҷустуҷӯ тағйир меёбад, ва он дар ҳисобот бо `↔` навишта мешавад.

## Log

- 2026-12-26 — сохта шуд.

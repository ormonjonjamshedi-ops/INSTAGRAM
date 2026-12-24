# 010 Захира, қисми 1: сервер

## Чӣ илова шуд
- `PUT` ва `DELETE /api/posts/:id/save`: захира кардан ва баровардан.
- Пости пеш аз пӯшида шудани аккаунт захирашуда барои захиракунанда намоён мемонад, бо файлҳояш (R-024).
- `core/access.ts`: `canReactToPost` ва `visiblePosts`.

## Барои 008, 009 ва 011
- **Like ва коммент:** `canReactToPost`, на `canViewPost`. Захиракунандаи бегона постро танҳо мебинад.
- **011:** истиснои репост дар `visiblePosts` ва `canReactToPost` илова мешавад, ҷояш дар код навишта шудааст.

## Санҷиш
Backend 167/167, frontend 214/214, typecheck, lint, build. База тағйир наёфтааст, migration нест.

## Not done
- Рӯйхати захираҳо, тугма ва таби «Захирашуда»: қисми 2, баъди merge-и 005.
- Ревюери алоҳида нагузаштааст.

🤖 Generated with [Claude Code](https://claude.com/claude-code)

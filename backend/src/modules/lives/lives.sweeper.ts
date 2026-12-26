// Раз в 10 секунд проверяет все эфиры (018-AC4, 018-AC8). Права проверяет сервер, а не браузер зрителя.
import type { Lives } from './lives.service.js';

const EVERY = 10_000;

export function startSweeper(lives: Lives): void {
  if (!lives.isOn) return;
  let isBusy = false;
  let hasOld = true; // комнаты, которые остались от прошлого запуска

  async function pass() {
    if (isBusy) return; // LiveKit отвечает медленно, а прошлый проход ещё идёт
    isBusy = true;
    try {
      if (hasOld) {
        await lives.closeOld();
        hasOld = false;
      }
    } catch (error) {
      console.error('Old live rooms are not closed yet:', (error as Error).name); // повторим через 10 секунд
    }
    await lives.sweep();
    isBusy = false;
  }

  void pass();
  setInterval(() => void pass(), EVERY).unref();
}

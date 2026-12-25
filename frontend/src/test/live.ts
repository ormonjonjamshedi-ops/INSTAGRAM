// A fake WebSocket for the tests. `lines` are all connections that the site has opened.
import { act } from '@testing-library/react';
import { vi } from 'vitest';

export class FakeLine {
  static lines: FakeLine[] = [];
  sent: string[] = [];
  isClosed = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;

  constructor(readonly url: string) {
    FakeLine.lines.push(this);
  }
  send(text: string) { this.sent.push(text); }
  close() {
    if (this.isClosed) return;
    this.isClosed = true;
    this.onclose?.();
  }

  /** The server says something. */
  say(message: object) { act(() => this.onmessage?.({ data: JSON.stringify(message) })); }
  /** The server takes the ticket. */
  open() {
    act(() => this.onopen?.());
    this.say({ type: 'ready' });
  }
}

export function stubLive() {
  FakeLine.lines = [];
  vi.stubGlobal('WebSocket', FakeLine);
  return FakeLine.lines;
}

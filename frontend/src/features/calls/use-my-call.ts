// The call I am in: enters it, keeps it and leaves it.
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { joinCall, leaveCall, refreshCalls, rememberCall, startCall, useCalls, type Call, type CallKind, type Entrance } from './api';
import type { CallRoom, Devices, DeviceProblem, EndReason, RoomLook } from './room';

export type Problem = 'busy' | 'inCall' | 'full' | 'over' | 'notAllowed' | 'moved' | 'lost' | 'failed' | `microphone.${DeviceProblem}`;
export type MyCall =
  | { step: 'idle' }
  | { step: 'entering' }
  | { step: 'in'; call: Call; look: RoomLook; cameraProblem: DeviceProblem | null };

type Work = { isStopped: boolean; callId?: string; room?: CallRoom };

export function useMyCall() {
  const client = useQueryClient();
  const { items } = useCalls();
  const [state, setState] = useState<MyCall>({ step: 'idle' });
  const [problem, setProblem] = useState<Problem | null>(null);
  const work = useRef<Work | null>(null);

  /** Ends my part of the call. `reason` is shown to the person, without it nothing is shown. */
  function finish(reason?: Problem) {
    const old = work.current;
    if (!old) return;
    old.isStopped = true;
    work.current = null;
    setState({ step: 'idle' });
    if (reason) setProblem(reason);
    void old.room?.leave().catch(() => {});
    // Opened in another tab: I am still in the call there.
    if (old.callId && reason !== 'moved') leaveCall(old.callId).catch(() => {}).finally(() => void refreshCalls(client));
  }

  async function enter(kind: CallKind, ask: () => Promise<Entrance>) {
    if (work.current) return setProblem('inCall');
    const mine: Work = { isStopped: false };
    work.current = mine;
    setProblem(null);
    setState({ step: 'entering' });

    let rtc: typeof import('./room');
    let devices: Devices;
    try {
      rtc = await import('./room');
    } catch {
      return stopWith(mine, 'failed');
    }
    try {
      devices = await rtc.openDevices(kind);
    } catch (error) {
      return stopWith(mine, `microphone.${rtc.problemOf(error)}`);
    }
    if (mine.isStopped) return rtc.closeDevices(devices);

    let entrance: Entrance;
    try {
      entrance = await ask();
    } catch (error) {
      rtc.closeDevices(devices);
      return stopWith(mine, reasonOf(error));
    }
    const { call, url, token } = entrance;
    const { cameraProblem } = devices;
    if (mine.isStopped) { // the person has changed his mind while the server was answering
      rtc.closeDevices(devices);
      return void leaveCall(call.id).catch(() => {});
    }
    mine.callId = call.id;
    await rememberCall(client, call);

    try {
      const room = await rtc.enterRoom({
        url, token, devices,
        onLook: (look) => { if (!mine.isStopped) setState({ step: 'in', call, look, cameraProblem }); },
        onEnd: (reason: EndReason) => { if (!mine.isStopped) finish(reason === 'over' ? undefined : reason); },
      });
      if (mine.isStopped) return void room.leave().catch(() => {});
      mine.room = room;
    } catch {
      if (!mine.isStopped) finish('failed');
    }
  }

  function stopWith(mine: Work, reason: Problem) {
    if (!mine.isStopped) finish(reason);
  }

  // The newest functions for the effects below.
  const latest = useRef({ finish });
  useEffect(() => {
    latest.current = { finish };
  });

  // The server says that I am not in this call any more.
  const callId = state.step === 'in' ? state.call.id : undefined;
  const isOver = callId !== undefined && !items.some((call) => call.id === callId && call.isIn);
  useEffect(() => {
    if (isOver) latest.current.finish();
  }, [isOver]);

  useEffect(() => {
    // The tab is closing: a usual request would be cut off.
    const sayGoodbye = () => {
      const id = work.current?.callId;
      if (id) void fetch(`/api/calls/${id}/me`, { method: 'DELETE', keepalive: true }).catch(() => {});
    };
    window.addEventListener('pagehide', sayGoodbye);
    return () => {
      window.removeEventListener('pagehide', sayGoodbye);
      latest.current.finish(); // the person has logged out
    };
  }, []);

  return {
    state,
    problem,
    forgetProblem: () => setProblem(null),
    start: (conversationId: string, kind: CallKind) => void enter(kind, () => startCall(conversationId, kind)),
    join: (call: Call) => void enter(call.kind, () => joinCall(call.id)),
    leave: () => finish(),
    setSound: (isOn: boolean) => work.current?.room?.setSound(isOn),
    setCamera: (isOn: boolean) => work.current?.room?.setCamera(isOn),
  };
}

const reasons: Record<string, Problem> = { PERSON_BUSY: 'busy', IN_CALL: 'inCall', CALL_FULL: 'full', NOT_FOUND: 'over', NOT_ACCEPTED: 'notAllowed' };
const reasonOf = (error: unknown): Problem => (error instanceof ApiError && reasons[error.code]) || 'failed';

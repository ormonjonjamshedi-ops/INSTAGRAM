'use client';

// Stands above all pages of the site: the window "somebody is calling" and the call itself. Going to another page does not end the call.
import { Phone, PhoneOff, Video } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { mainButton, quietButton } from '../../shared/ui/button-style';
import { Dialog } from '../../shared/ui/dialog';
import { FullDialog } from '../../shared/ui/full-dialog';
import { Avatar } from '../../shared/ui/avatar';
import { GroupAvatar } from '../messages/group-avatar';
import { declineCall, refreshCalls, useCalls, type Call, type CallKind } from './api';
import { CallWindow } from './call-window';
import { ring } from './ring';
import { useMyCall } from './use-my-call';

type Actions = { start: (conversationId: string, kind: CallKind) => void; join: (call: Call) => void; isBusy: boolean };
const CallContext = createContext<Actions>({ start: () => {}, join: () => {}, isBusy: false });

export function CallCenter({ children }: { children: ReactNode }) {
  const { t } = useTranslation('calls');
  const { items } = useCalls();
  const mine = useMyCall();
  const { state, problem } = mine;
  const [hidden, setHidden] = useState<string[]>([]); // the calls whose window I have closed here
  const isBusy = state.step !== 'idle';
  const incoming = isBusy ? undefined : items.find((call) => call.isRinging && !hidden.includes(call.id));
  const hide = (call: Call) => setHidden((old) => [...old, call.id]);

  return (
    <CallContext value={{ start: mine.start, join: mine.join, isBusy }}>
      {children}
      {incoming && (
        <IncomingCall key={incoming.id} call={incoming} onHide={() => hide(incoming)}
          onAccept={() => {
            hide(incoming);
            mine.join(incoming);
          }} />
      )}
      {isBusy && <CallWindow mine={mine} state={state} />}
      {problem && (
        <Dialog title={t('call')} close={t('close')} onClose={mine.forgetProblem}>
          <p role="alert" className="p-6 text-center text-sm">{t(`problems.${problem}`)}</p>
        </Dialog>
      )}
    </CallContext>
  );
}

/** Somebody is calling me. Escape hides the window and the sound, but does not answer. */
function IncomingCall({ call, onAccept, onHide }: { call: Call; onAccept: () => void; onHide: () => void }) {
  const { t } = useTranslation('calls');
  const client = useQueryClient();
  useEffect(ring, []);
  const caller = call.people[0]?.fullName;

  function decline() {
    onHide();
    declineCall(call.id).catch(() => {}).finally(() => void refreshCalls(client)); // it can be over already
  }

  return (
    <FullDialog label={t('incoming')} onClose={onHide} className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-2xl border border-border shadow-xl backdrop:backdrop-brightness-50">
      <div className="flex flex-col items-center gap-4 p-6 text-center">
        <CallPicture call={call} className="size-24" />
        <div className="max-w-full">
          <p className="text-lg font-semibold wrap-anywhere">{call.title}</p>
          <p className="text-sm wrap-anywhere text-muted">
            {call.isGroup && caller ? `${caller}: ` : ''}{t(call.kind === 'VIDEO' ? 'incomingVideo' : 'incomingVoice')}
          </p>
        </div>
        <div className="flex w-full gap-3">
          <button type="button" onClick={decline} className={`${quietButton} flex flex-1 items-center justify-center gap-2`}>
            <PhoneOff aria-hidden className="size-4" />{t('decline')}
          </button>
          <button type="button" onClick={onAccept} className={`${mainButton} flex flex-1 items-center justify-center gap-2`}>
            <Phone aria-hidden className="size-4" />{t('accept')}
          </button>
        </div>
      </div>
    </FullDialog>
  );
}

export const CallPicture = ({ call, className }: { call: Call; className: string }) =>
  (call.isGroup ? <GroupAvatar url={call.photoUrl} className={className} /> : <Avatar url={call.photoUrl} className={className} />);

/** The two buttons on top of a chat. While a call goes on here, CallBar stands instead. */
export function CallButtons({ conversationId, canCall }: { conversationId: string; canCall?: boolean }) {
  const { t } = useTranslation('calls');
  const { enabled, items } = useCalls();
  const { start, isBusy } = useContext(CallContext);
  if (!enabled || !canCall || items.some((call) => call.conversationId === conversationId)) return null;
  const buttons = [{ kind: 'VOICE', name: t('startVoice'), Icon: Phone }, { kind: 'VIDEO', name: t('startVideo'), Icon: Video }] as const;
  return (
    <div className="ml-auto flex shrink-0 gap-1">
      {buttons.map(({ kind, name, Icon }) => (
        <button key={kind} type="button" aria-label={name} title={name} disabled={isBusy} onClick={() => start(conversationId, kind)}
          className="cursor-pointer rounded-full p-2 hover:bg-surface disabled:cursor-not-allowed disabled:text-muted">
          <Icon aria-hidden className="size-6" />
        </button>
      ))}
    </div>
  );
}

/** A call goes on in this chat and I am not in it. */
export function CallBar({ conversationId }: { conversationId: string }) {
  const { t } = useTranslation('calls');
  const { items } = useCalls();
  const { join, isBusy } = useContext(CallContext);
  const call = items.find((one) => one.conversationId === conversationId);
  if (!call || isBusy) return null;
  return (
    <div role="status" className="flex items-center gap-3 border-b border-border bg-surface px-4 py-2 text-sm">
      <Phone aria-hidden className="size-4 shrink-0" />
      <span className="min-w-0 flex-1">{t('goesOn', { number: call.people.length })}</span>
      <button type="button" onClick={() => join(call)} className={mainButton}>{t('join')}</button>
    </div>
  );
}

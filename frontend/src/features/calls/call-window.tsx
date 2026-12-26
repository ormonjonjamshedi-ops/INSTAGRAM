// The call itself: from one to ten people, always on a dark background.
import { Maximize2, Mic, MicOff, Minimize2, PhoneOff, Video, VideoOff, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '../../shared/ui/avatar';
import { FullDialog } from '../../shared/ui/full-dialog';
import { useMe } from '../auth/use-me';
import { clockOf } from '../messages/time';
import { useCalls, type Call } from './api';
import type { DeviceProblem, Seat } from './room';
import type { MyCall, useMyCall } from './use-my-call';

type CallWindowProps = { mine: ReturnType<typeof useMyCall>; state: MyCall };

export function CallWindow({ mine, state }: CallWindowProps) {
  const { t } = useTranslation('calls');
  const { items } = useCalls();
  const [isSmall, setIsSmall] = useState(false);
  const [cameraProblem, setCameraProblem] = useState<DeviceProblem | null>(null);
  const inside = state.step === 'in' ? state : undefined;
  // The list is fresher than the call I got at the door.
  const call = inside && (items.find((one) => one.id === inside.call.id) ?? inside.call);
  const me = inside?.look.seats.find((seat) => seat.isMe);
  const problem = cameraProblem ?? inside?.cameraProblem;
  const title = call?.title ?? t('call');

  if (isSmall) {
    return (
      <div className="always-dark fixed inset-x-3 top-3 z-50 mx-auto flex max-w-sm items-center gap-3 rounded-full border border-border bg-surface py-1.5 pr-1.5 pl-4 text-sm text-text shadow-xl">
        <span className="min-w-0 flex-1 truncate"><b className="font-semibold">{title}</b> <Status call={call} /></span>
        <RoundButton name={t('open')} Icon={Maximize2} isSmall onClick={() => setIsSmall(false)} />
        <RoundButton name={t('leave')} Icon={PhoneOff} isMain isSmall onClick={mine.leave} />
      </div>
    );
  }

  async function toggleCamera() {
    setCameraProblem(null);
    try {
      await mine.setCamera(!me?.video);
    } catch (error) {
      setCameraProblem((await import('./room')).problemOf(error));
    }
  }

  return (
    <FullDialog label={t('call')} onClose={() => setIsSmall(true)} className="always-dark m-0 h-dvh w-full">
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{title}</p>
            <p className="text-sm text-muted"><Status call={call} /></p>
          </div>
          <RoundButton name={t('makeSmall')} Icon={Minimize2} isSmall onClick={() => setIsSmall(true)} />
        </header>
        {inside?.look.isLost && <p role="alert" className="px-4 pb-2 text-center text-sm">{t('reconnecting')}</p>}
        {problem && <p role="alert" className="px-4 pb-2 text-center text-sm text-muted">{t(`camera.${problem}`)}</p>}
        <ul aria-label={t('people')} className={`grid min-h-0 flex-1 auto-rows-fr gap-2 px-2 ${columnsFor(inside?.look.seats.length ?? 0)}`}>
          {inside?.look.seats.map((seat) => <SeatTile key={seat.identity} seat={seat} person={call?.people.find((one) => one.identity === seat.identity)} />)}
        </ul>
        <div className="flex justify-center gap-5 px-4 py-5">
          {inside && me && (
            <>
              <RoundButton name={t(me.hasSound ? 'soundOff' : 'soundOn')} Icon={me.hasSound ? Mic : MicOff} isOff={!me.hasSound}
                onClick={() => void mine.setSound(!me.hasSound)?.catch(() => {})} />
              <RoundButton name={t(me.video ? 'cameraOff' : 'cameraOn')} Icon={me.video ? Video : VideoOff} isOff={!me.video} onClick={() => void toggleCamera()} />
            </>
          )}
          <RoundButton name={t('leave')} Icon={PhoneOff} isMain onClick={mine.leave} />
        </div>
      </div>
    </FullDialog>
  );
}

/** Ten people fit on a small phone without scrolling: three in a row. */
function columnsFor(people: number): string {
  if (people <= 1) return 'grid-cols-1';
  if (people === 2) return 'grid-cols-1 md:grid-cols-2';
  if (people <= 4) return 'grid-cols-2';
  if (people <= 6) return 'grid-cols-2 md:grid-cols-3';
  return people <= 9 ? 'grid-cols-3' : 'grid-cols-3 md:grid-cols-4';
}

/** "Calling…" and then how long we talk. */
function Status({ call }: { call?: Call }) {
  const { t } = useTranslation('calls');
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  if (!call) return <span role="status">{t('connecting')}</span>;
  if (!call.isAnswered) return <span role="status">{t('ringing')}</span>;
  return <span role="timer">{clockOf(Math.max(0, (now - new Date(call.startedAt).getTime()) / 1000))}</span>;
}

function SeatTile({ seat: { isMe, hasSound, isSpeaking, video }, person }: { seat: Seat; person?: Call['people'][number] }) {
  const { t } = useTranslation('calls');
  const me = useMe();
  const screen = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = screen.current;
    if (!video || !element) return;
    video.attach(element);
    return () => void video.detach(element);
  }, [video]);
  const name = isMe ? t('me') : person?.fullName ?? '';

  return (
    <li className={`relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-xl border-2 bg-surface ${isSpeaking ? 'border-accent' : 'border-transparent'}`}>
      {video
        ? <video ref={screen} autoPlay playsInline muted={isMe} aria-label={name} className={`absolute inset-0 size-full object-cover ${isMe ? '-scale-x-100' : ''}`} />
        : <Avatar url={isMe ? me?.avatarUrl : person?.avatarUrl} className="aspect-square h-1/2 max-h-32" />}
      <span className="absolute bottom-1 left-1 flex max-w-[calc(100%-0.5rem)] items-center gap-1 rounded-md bg-bg px-1.5 py-0.5 text-xs">
        {!hasSound && <MicOff role="img" aria-label={t('noSound')} className="size-3.5 shrink-0" />}
        <span className="truncate">{name}</span>
      </span>
    </li>
  );
}

type RoundButtonProps = { name: string; Icon: LucideIcon; onClick: () => void; isOff?: boolean; isMain?: boolean; isSmall?: boolean };

function RoundButton({ name, Icon, onClick, isOff, isMain, isSmall }: RoundButtonProps) {
  const colour = isMain ? 'bg-text text-bg' : isOff ? 'bg-bg text-muted ring-1 ring-border' : 'bg-surface text-text';
  return (
    <button type="button" aria-label={name} title={name} onClick={onClick} className={`shrink-0 cursor-pointer rounded-full hover:opacity-80 ${isSmall ? 'p-2' : 'p-4'} ${colour}`}>
      <Icon aria-hidden className={isSmall ? 'size-5' : 'size-6'} />
    </button>
  );
}

// The round button in the bottom right corner of a wide screen. It opens the messages.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { MessagesIcon } from '../shared/ui/icons';

export function MessagesButton() {
  const { t } = useTranslation('shell');
  const pathname = usePathname();
  if (pathname.startsWith('/messages')) return null;

  return (
    <Link href="/messages"
      className="fixed right-8 bottom-8 hidden items-center gap-3 rounded-full border border-border bg-bg px-5 py-3.5 font-semibold shadow-lg hover:bg-surface xl:flex">
      <MessagesIcon className="size-6" />
      {t('menu.messages')}
    </Link>
  );
}

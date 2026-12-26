// Кнопка «Пахши зинда» на странице «Сохтан». Без ключей LiveKit на сервере её нет (018-AC21).
import { Radio } from 'lucide-react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { quietButton } from '../../shared/ui/button-style';
import { useLives } from './api';

export function StartLiveLink() {
  const { t } = useTranslation('lives');
  const { data } = useLives();
  if (!data?.enabled) return null;
  return <Link href="/live" className={`mb-4 flex w-fit items-center gap-2 ${quietButton}`}><Radio aria-hidden className="size-5" />{t('title')}</Link>;
}

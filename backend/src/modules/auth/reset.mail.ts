// The letter with the link to a new password. Plain text: the mail service cannot change the link in it.
import type { Mail } from '../../core/mail.js';

export const mailLanguages = ['tg', 'ru', 'en'] as const;
export type MailLanguage = (typeof mailLanguages)[number];

const texts: Record<MailLanguage, { subject: string; before: string; after: string }> = {
  tg: {
    subject: 'Lahza: Пароли нав',
    before: 'Барои гузоштани пароли нав ин линкро кушоед:',
    after: 'Линк 30 дақиқа ва танҳо як бор кор мекунад. Агар шумо инро нахоста бошед, ба ин мактуб аҳамият надиҳед: паролатон иваз намешавад.',
  },
  ru: {
    subject: 'Lahza: Новый пароль',
    before: 'Чтобы задать новый пароль, откройте ссылку:',
    after: 'Ссылка работает 30 минут и только один раз. Если вы этого не просили, ничего не делайте: ваш пароль не изменится.',
  },
  en: {
    subject: 'Lahza: New password',
    before: 'To set a new password, open this link:',
    after: 'The link works for 30 minutes and only once. If you did not ask for it, do nothing: your password will not change.',
  },
};

export function resetMail(to: string, link: string, language: MailLanguage): Mail {
  const { subject, before, after } = texts[language];
  return { to, subject, text: `${before}\n\n${link}\n\n${after}\n` };
}

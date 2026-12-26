// Prices. Inside the site a price is a whole number of hundredths: 12.50 is 1250.
import { useTranslation } from 'react-i18next';
import type { Product } from '../post/api';

export const currencies = ['TJS', 'RUB', 'USD'] as const;

/** Reads what the person has typed: "12.5", "12,50", "1 200". Returns null when it is not a price. */
export function readPrice(text: string): number | null {
  const [, whole, part = ''] = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(text.replace(/\s/g, '')) ?? [];
  const cents = Number(whole) * 100 + Number(part.padEnd(2, '0'));
  return cents > 0 ? cents : null; // also for NaN
}

/** For the field of the form: 1250 is "12.50", 1200 is "12". */
export const writePrice = (cents: number) => (cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2));

/** For reading: "1 200,50 сомонӣ". */
export function usePriceText() {
  const { t } = useTranslation('shop');
  return ({ priceCents, currency }: Pick<Product, 'priceCents' | 'currency'>) => {
    const number = (priceCents / 100).toLocaleString('ru-RU', { minimumFractionDigits: priceCents % 100 === 0 ? 0 : 2 });
    return `${number} ${t(`currency.${currency}`)}`;
  };
}

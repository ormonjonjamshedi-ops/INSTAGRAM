// Posts of people you do not follow, in three columns. Feature 014 will fill the squares.
import { useTranslation } from 'react-i18next';

const emptySquares = [1, 2, 3, 4, 5, 6, 7, 8, 9];

export function ExplorePage() {
  const { t } = useTranslation(['pages', 'shell']);
  return (
    <>
      <h1 className="mb-5 text-2xl font-bold">{t('shell:menu.explore')}</h1>
      <p className="mb-5 text-sm text-muted">{t('explore.empty')}</p>
      <div data-testid="explore-grid" aria-hidden className="grid grid-cols-3 gap-1">
        {emptySquares.map((square) => (
          <div key={square} className="aspect-square bg-surface" />
        ))}
      </div>
    </>
  );
}

'use client';

// The first page: stories on top, the feed under them.
import { Feed } from '../features/feed/feed';
import { StoryRow } from '../features/stories/story-row';

export function HomePage() {
  return (
    <>
      <StoryRow />
      <Feed />
    </>
  );
}

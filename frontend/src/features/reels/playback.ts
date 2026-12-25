// How the videos are played. The choice stays for all reels until the page is closed.
export const speeds = [0.5, 1, 1.5, 2] as const;
export type Playback = {
  speed: (typeof speeds)[number];
  goesOn: boolean; // at the end of a video the next reel opens by itself
};
export const normalPlayback: Playback = { speed: 1, goesOn: false };

/** The place and the colour of a message: mine goes from purple to blue on the right, the other one is grey on the left. */
export const rowStyle = (isMine: boolean) => `group flex items-end gap-2 ${isMine ? 'flex-row-reverse' : ''}`;

export const textStyle = (isMine: boolean, width = 'max-w-[75%]') =>
  `${width} rounded-3xl px-3.5 py-2 text-[15px] leading-5 whitespace-pre-line wrap-anywhere ${isMine ? 'bg-my-message text-on-accent' : 'bg-surface'}`;

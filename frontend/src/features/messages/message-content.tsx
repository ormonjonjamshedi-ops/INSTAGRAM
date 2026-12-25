// What is inside a message.
import type { Message } from './api';
import { textStyle } from './bubble-style';

export function MessageContent({ message: { isMine, text } }: { message: Message }) {
  return <p className={textStyle(isMine)}>{text}</p>;
}

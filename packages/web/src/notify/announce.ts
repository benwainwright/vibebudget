const SAME_AGAIN = '\u{A0}';

type Speak = (text: string) => void;

const announcer = { spoken: '', speakers: new Set<Speak>() };

export function announce(text: string) {
  announcer.spoken = text === announcer.spoken ? `${text}${SAME_AGAIN}` : text;
  [...announcer.speakers].at(-1)?.(announcer.spoken);
}

export function speakWith(speak: Speak) {
  announcer.speakers.add(speak);
  return () => {
    announcer.speakers.delete(speak);
  };
}

import { shortTargetText, targetText, type TargetTextInput } from './target-text.ts';

export function TargetText(said: TargetTextInput) {
  return (
    <>
      <span className="hide-narrow">{targetText(said)}</span>
      <span className="only-narrow">{shortTargetText(said)}</span>
    </>
  );
}

import { ConfirmPanel } from '#src/components/ConfirmPanel/ConfirmPanel.tsx';
import { counted } from '#src/lib/counted.ts';

interface SignOutWarningProperties {
  readonly toLose: number;
  readonly onSignOut: () => void;
  readonly onStay: () => void;
}

export function SignOutWarning({ toLose, onSignOut, onStay }: SignOutWarningProperties) {
  return (
    <ConfirmPanel
      open={toLose > 0}
      title="Sign out and lose changes?"
      confirmText="Lose them and sign out"
      cancelText="Stay signed in"
      danger
      onConfirm={onSignOut}
      onClose={onStay}
    >
      {counted(toLose, 'change')} made offline still to be saved. Signing out now loses {toLose === 1 ? 'it' : 'them'}.
    </ConfirmPanel>
  );
}

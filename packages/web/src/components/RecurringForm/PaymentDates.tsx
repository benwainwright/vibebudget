import { TextField } from '#src/components/TextField.tsx';
import type { useRecurringForm } from './useRecurringForm.ts';

type PaymentDatesProperties = Readonly<
  Pick<ReturnType<typeof useRecurringForm>, 'frequency' | 'tried' | 'anchorDate' | 'setAnchorDate' | 'nextShown' | 'setNextText'>
>;

const DATE_STYLE = { flex: 1, minWidth: 160 };

export function PaymentDates({ frequency, tried, anchorDate, setAnchorDate, nextShown, setNextText }: PaymentDatesProperties) {
  const isOnce = frequency === 'once';
  return (
    <>
      <TextField
        label={isOnce ? 'Date' : 'Date of one payment'}
        description={isOnce ? undefined : 'Such as the last one'}
        error={tried && !anchorDate ? 'Needed for the budget and forecast to include it' : undefined}
        type="date"
        value={anchorDate}
        onChange={setAnchorDate}
        style={DATE_STYLE}
      />
      {!isOnce && (
        <TextField
          label="Next payment"
          description="The rest follow on from it. Change it if that payment was late"
          type="date"
          value={nextShown}
          onChange={setNextText}
          style={DATE_STYLE}
        />
      )}
    </>
  );
}

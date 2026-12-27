import { DateField } from '#src/components/core/DateField/DateField.tsx';
import type { useRecurringForm } from './useRecurringForm.ts';

type PaymentDatesProperties = Readonly<
  Pick<
    ReturnType<typeof useRecurringForm>,
    'frequency' | 'problems' | 'show' | 'anchorDate' | 'setAnchorDate' | 'nextShown' | 'setNextText'
  >
>;

const DATE_STYLE = { flex: 1, minWidth: 160 };

export function PaymentDates({
  frequency,
  problems,
  show,
  anchorDate,
  setAnchorDate,
  nextShown,
  setNextText,
}: PaymentDatesProperties) {
  const isOnce = frequency === 'once';
  return (
    <>
      <DateField
        label={isOnce ? 'Date' : 'Date of one payment'}
        description={isOnce ? undefined : 'Such as the last one'}
        error={show(problems.anchorDate)}
        canClear
        value={anchorDate}
        onChange={setAnchorDate}
        style={DATE_STYLE}
      />
      {!isOnce && (
        <DateField
          label="Next payment"
          description="The rest follow on from it. Change it if that payment was late"
          error={show(problems.nextDate)}
          canClear
          value={nextShown}
          onChange={setNextText}
          style={DATE_STYLE}
        />
      )}
    </>
  );
}

import { Muted } from '#src/components/core/Muted.tsx';

export function BalanceNote() {
  return (
    <Muted small>
      The budget balances when every target and payment in the next 12 months is funded by the day
      it’s due, and the trend in the lowest on hand each month over those 12 months is flat or
      rising, to the nearest pound a month. That’s whichever dates are shown here. The trend and its
      graph start next month, as part of this one has gone, and the trend leaves out a last month
      that’s only partly shown. A longer target’s share still counts if it’s made up later the same
      month, and so does what a target has already spent. Starts from the balances of your accounts
      on the budget, less what’s already set aside for longer targets: those that come round less
      than monthly, or only once. Their share for each month goes on the day of the month they’re
      due. Once put away it’s never on hand again, so a payment made with it is listed only for what
      it doesn’t cover. What’s set aside drops when a longer target falls due, as that money is then
      spent. Scheduled payments that are overdue are expected today. A category with schedules
      spends only those, so its target isn’t counted twice. Ready to Assign is shared out today, as
      auto budget would. A target is short because of spending when its category has already spent
      money meant for that date. Money’s age counts from the day it was budgeted, or put away for
      longer targets. For money budgeted before those days were recorded, it counts from the 1st of
      the month it was for.
    </Muted>
  );
}

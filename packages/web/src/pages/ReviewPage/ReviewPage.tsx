import { Typography } from 'antd';
import { Link } from 'react-router';
import { BackLink } from '#src/components/core/BackLink.tsx';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { FormPage } from '#src/components/core/FormPage.tsx';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { ReviewForm } from './ReviewForm/ReviewForm.tsx';
import { useReviewPage } from './useReviewPage.ts';

export function ReviewPage() {
  const { monthName, review, toDo, error, isPending } = useReviewPage();
  return (
    <FormPage>
      <BackLink to="/">Home</BackLink>
      <PageHeader title={`Review ${monthName}`} extra={<Link to="/reports?tab=changes&range=last-month">Go to Reports</Link>} />
      <HowThisWorks>
        Each repeating target is compared with what you spent in the last three full months. Ones for scheduled payments, and any you’ve
        already changed or snoozed, are left out. A new target starts this month. Months you’ve already funded are topped up or trimmed to
        match, the soonest first.
      </HowThisWorks>
      {error && <LoadFailed what="your review" error={error} />}
      {isPending && <Loading />}
      {review && (
        <Typography.Text data-testid="review-totals">
          {formatMoneyAmount(review.income)} came in and {formatMoneyAmount(review.spent)} went out.
        </Typography.Text>
      )}
      {toDo && <ReviewForm review={toDo} />}
      {review && !toDo && (
        <EmptyPage action={<ButtonLink to="/budget">Go to Budget</ButtonLink>}>
          {review.isReviewed ? `You’ve reviewed ${monthName}.` : 'Your targets fit what you’ve been spending.'}
        </EmptyPage>
      )}
    </FormPage>
  );
}

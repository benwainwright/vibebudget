import { Flex, Typography } from 'antd';
import { ButtonLink } from '#src/components/core/ButtonLink/ButtonLink.tsx';
import { DashboardCard } from '#src/pages/DashboardPage/DashboardCard/DashboardCard.tsx';
import { useReviewCard } from './useReviewCard.ts';

export function ReviewCard() {
  const review = useReviewCard();
  if (!review) {
    return null;
  }
  return (
    <DashboardCard title="Monthly review">
      <Flex vertical gap={12} align="flex-start" data-testid="month-review">
        <Typography.Text>{review.what} fit what you’ve been spending.</Typography.Text>
        <ButtonLink to="/review">Review {review.monthName}</ButtonLink>
      </Flex>
    </DashboardCard>
  );
}

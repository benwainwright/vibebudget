import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Flex, Typography } from 'antd';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { useWhyCategory, type WhyCategoryProperties } from './useWhyCategory.ts';
import styles from './WhyCategory.module.css';
import { WhyStep } from './WhyStep.tsx';

export function WhyCategory(properties: WhyCategoryProperties) {
  const { error, shown } = useWhyCategory(properties);
  if (error) {
    return <LoadFailed what="the reason for this category" error={error} />;
  }
  if (!shown) {
    return <Loading />;
  }
  return (
    <Flex vertical gap={16}>
      <div>
        <Typography.Title level={3} style={{ margin: 0 }}>
          {shown.category}
        </Typography.Title>
        <Typography.Text>{shown.reason}</Typography.Text>
      </div>
      <ol className={styles['steps']} aria-label="What was checked">
        {shown.steps.map((step) => (
          <WhyStep key={step.label} step={step} />
        ))}
      </ol>
      <HowThisWorks>
        A transaction takes the first category it finds, going down this list. The last category
        used for the payee counts only as a payment comes in from the bank. A category you choose
        yourself always stays, as do splits and transfers. This shows the rules and schedules as
        they are now.
      </HowThisWorks>
    </Flex>
  );
}

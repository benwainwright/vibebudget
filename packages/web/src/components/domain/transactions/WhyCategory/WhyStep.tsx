import { CheckCircleFilled } from '@ant-design/icons';
import type { Step } from './steps.ts';
import styles from './WhyCategory.module.css';

interface WhyStepProperties {
  readonly step: Step;
}

export function WhyStep({ step: { label, isDecider, findings } }: WhyStepProperties) {
  return (
    <li className={[styles['step'], isDecider && styles['decided']].filter(Boolean).join(' ')}>
      <span className={styles['mark']}>
        {isDecider && <CheckCircleFilled role="img" aria-label="This decided it" />}
      </span>
      <span className={styles['label']}>{label}</span>
      <span className={styles['findings']}>
        {findings.map(({ key, text, isUsed }) => (
          <span key={key} className={isUsed ? undefined : styles['unused']}>
            {text}
          </span>
        ))}
      </span>
    </li>
  );
}

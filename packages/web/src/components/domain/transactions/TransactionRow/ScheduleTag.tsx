import { addTip } from '#src/lib/tip.ts';
import { Link } from 'react-router';
import { Tag } from 'antd';
import { RetweetOutlined } from '@ant-design/icons';

interface ScheduleTagProperties {
  readonly id: string;
  readonly name: string | undefined;
}

export function ScheduleTag({ id, name = 'Scheduled payment' }: ScheduleTagProperties) {
  return (
    <Link to={`/settings/scheduled?edit=${id}`} {...addTip('Edit this scheduled payment')}>
      <Tag color="purple" icon={<RetweetOutlined aria-hidden />} style={{ cursor: 'pointer' }}>
        {name}
      </Tag>
    </Link>
  );
}

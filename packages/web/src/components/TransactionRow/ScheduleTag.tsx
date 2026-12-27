import { Link } from 'react-router';
import { Tag } from 'antd';
import { RetweetOutlined } from '@ant-design/icons';

interface ScheduleTagProperties {
  readonly id: string;
  readonly name: string | undefined;
}

export function ScheduleTag({ id, name = 'Recurring' }: ScheduleTagProperties) {
  return (
    <Link to={`/settings/scheduled?edit=${id}`} title="Edit this scheduled payment">
      <Tag color="purple" icon={<RetweetOutlined aria-hidden />} style={{ cursor: 'pointer' }}>
        {name}
      </Tag>
    </Link>
  );
}

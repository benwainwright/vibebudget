import { Link } from 'react-router';
import { Tag } from 'antd';
import { RetweetOutlined } from '@ant-design/icons';

export function ScheduleTag({ id, name = 'Recurring' }: { id: string; name: string | undefined }) {
  return (
    <Link to={`/settings/scheduled?edit=${id}`} title="Edit this schedule">
      <Tag color="purple" icon={<RetweetOutlined aria-hidden />} style={{ cursor: 'pointer' }}>
        {name}
      </Tag>
    </Link>
  );
}

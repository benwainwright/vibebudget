import { Skeleton } from 'antd';

const SWITCH_SIZE = { width: 44, minWidth: 44, height: 22, borderRadius: 11 };

export function UnknownSwitch() {
  return <Skeleton.Node style={SWITCH_SIZE}> </Skeleton.Node>;
}

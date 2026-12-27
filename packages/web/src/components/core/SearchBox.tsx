import { SearchOutlined } from '@ant-design/icons';
import { Input } from 'antd';
import { Announced } from './Announced/Announced.tsx';

interface SearchBoxProperties {
  readonly what: string;
  readonly found: number;
  readonly placeholder?: string;
  readonly value: string;
  readonly onChange: (text: string) => void;
}

export function SearchBox({
  what,
  found,
  placeholder = `Search ${what}`,
  value,
  onChange,
}: SearchBoxProperties) {
  return (
    <>
      <Announced
        text={found === 0 || value.trim() === '' ? '' : `Showing ${String(found)} ${what}`}
      />
      <Input
        aria-label={`Search ${what}`}
        placeholder={placeholder}
        prefix={<SearchOutlined aria-hidden />}
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
        allowClear
      />
    </>
  );
}

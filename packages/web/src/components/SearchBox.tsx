import { SearchOutlined } from '@ant-design/icons';
import { Input } from 'antd';

interface SearchBoxProperties {
  readonly label: string;
  readonly placeholder?: string;
  readonly value: string;
  readonly onChange: (text: string) => void;
}

export function SearchBox({ label, placeholder = label, value, onChange }: SearchBoxProperties) {
  return (
    <Input
      aria-label={label}
      placeholder={placeholder}
      prefix={<SearchOutlined aria-hidden />}
      value={value}
      onChange={(event) => {
        onChange(event.currentTarget.value);
      }}
      allowClear
    />
  );
}

import { SwitchField } from '#src/components/core/SwitchField.tsx';

type SalarySwitchProperties = Readonly<{
  isSalary: boolean;
  setIsSalary: (isSalary: boolean) => void;
}>;

export function SalarySwitch({ isSalary, setIsSalary }: SalarySwitchProperties) {
  return (
    <SwitchField
      label="This is my salary"
      description="Pay days divide your budget into periods for auto budget"
      checked={isSalary}
      onChange={setIsSalary}
    />
  );
}

import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentProps } from 'react';
import { Failed } from '#src/components/core/Failed.tsx';
import { ErrorBoundary } from '#src/components/core/ErrorBoundary.tsx';

const Guarded = ({
  children,
  fallback,
}: Readonly<Pick<ComponentProps<typeof ErrorBoundary>, 'children' | 'fallback'>>) => (
  <ErrorBoundary fallback={fallback}>{children}</ErrorBoundary>
);

const meta = {
  component: Guarded,
  args: {
    children: 'The page, when nothing goes wrong',
    fallback: <Failed title="This couldn’t be shown" />,
  },
} satisfies Meta<typeof Guarded>;

export default meta;

type Story = StoryObj<typeof meta>;

function Breaks(): never {
  throw new Error('Broken on purpose, to show what appears instead');
}

export const Working: Story = {};

export const Broken: Story = { args: { children: <Breaks /> } };

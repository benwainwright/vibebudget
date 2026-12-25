import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Dragged } from '../src/pages/BudgetPage/BudgetTable/Dragged/Dragged.tsx';

it('shows the name of what’s being dragged', () => {
  render(<Dragged name="Groceries" />);
  expect(screen.getByText('Groceries')).toBeVisible();
});

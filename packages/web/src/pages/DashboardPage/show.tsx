import type { ReactNode } from 'react';
import { card } from './DashboardPage.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';

export const show = (children: ReactNode) => card({ title: 'Overspent', children, extra: <Muted small>This month</Muted> });

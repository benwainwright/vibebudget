import type { ReportActivity } from '@budget/core';
import { Alert, Flex, Modal, Spin } from 'antd';
import { Fragment } from 'react';
import { Link } from 'react-router';
import { formatDate, money } from '../format.ts';
import { type ReportActivityFilter, useReportActivity } from '../queries.ts';
import { clause, searchLink } from '../searchLink.ts';
import { Muted } from '../ui.tsx';
import { MoreRows, useDrawnRows } from './MoreRows.tsx';

/** An amount in the spending report to list the transactions of. */
export interface ActivityOf extends Omit<ReportActivityFilter, 'categoryIds'> {
  title: string;
  /** The categories it adds up, null for no category, in the order to list them. */
  categories: { id: string | null; name: string }[];
}

const sum = (items: ReportActivity[]) => items.reduce((total, item) => total + item.amount, 0);

function Activity({ of }: { of: ActivityOf }) {
  const { kind, from, to, categories } = of;
  const activity = useReportActivity({ kind, from, to, categoryIds: categories.map((category) => category.id) });
  const { drawn, showMore } = useDrawnRows(`${kind} ${of.title}`);

  if (activity.error) return <Alert type="error" title={activity.error.message} />;
  if (!activity.data) {
    return (
      <Flex justify="center">
        <Spin size="small" />
      </Flex>
    );
  }
  const items = activity.data;
  // By category, each newest first, as they come.
  const sections = categories
    .map((category) => ({ ...category, items: items.filter((item) => item.categoryId === category.id) }))
    .filter((section) => section.items.length > 0);
  const shown = new Set(sections.flatMap((section) => section.items).slice(0, drawn));
  return (
    <Flex vertical gap={12}>
      <div className="app-table-wrap" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
        <table className="app-table" aria-label={of.title}>
          <tbody>
            {sections.map((section) => (
              <Fragment key={String(section.id)}>
                {categories.length > 1 && (
                  <tr className="app-table-group" data-testid={`activity-category-${section.name}`}>
                    <td colSpan={2}>{section.name}</td>
                    <td className="num">{money(sum(section.items))}</td>
                  </tr>
                )}
                {section.items
                  .filter((item) => shown.has(item))
                  .map((item) => (
                    <tr key={item.id} data-testid="activity">
                      <td style={{ whiteSpace: 'nowrap' }}>{formatDate(item.date)}</td>
                      <td style={{ width: '100%', overflowWrap: 'anywhere' }}>
                        <Link to={searchLink(`${clause('payee', item.payee)} and date = ${item.date}`)} className="category-link">
                          {item.payee || 'No payee'}
                        </Link>
                        {item.memo && (
                          <div>
                            <Muted small>{item.memo}</Muted>
                          </div>
                        )}
                      </td>
                      <td className="num">{money(item.amount)}</td>
                    </tr>
                  ))}
              </Fragment>
            ))}
          </tbody>
          <tfoot>
            <tr data-testid="activity-total">
              <th colSpan={2}>Total</th>
              <th className="num">{money(sum(items))}</th>
            </tr>
          </tfoot>
        </table>
        <MoreRows more={drawn < items.length} onMore={showMore} />
      </div>
    </Flex>
  );
}

/** The transactions that make up an amount in the spending report, under their categories when it has several. */
export function ActivityModal({ of, onClose }: { of: ActivityOf | null; onClose: () => void }) {
  return (
    <Modal open={of !== null} title={of?.title} onCancel={onClose} footer={null} width={640} destroyOnHidden>
      {of && <Activity of={of} />}
    </Modal>
  );
}

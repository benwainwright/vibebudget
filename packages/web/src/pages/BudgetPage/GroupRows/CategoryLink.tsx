import { EditOutlined } from '@ant-design/icons';
import { required } from '@budget/core';
import { Flex } from 'antd';
import { Link } from 'react-router';
import { categoryMonthLink } from '#src/lib/search-link.ts';
import { RowTool } from '#src/pages/BudgetPage/RowTool.tsx';
import { CategoryMenu } from './CategoryMenu.tsx';
import type { RowProperties } from './row-tools.ts';

export function CategoryLink({ category, tools }: RowProperties) {
  const { month, onEdit, savedCategory } = tools;
  const saved = savedCategory(category.id);
  return (
    <Flex gap={4} align="center">
      <Link
        to={categoryMonthLink(category.name, month)}
        aria-label={`Activity in ${category.name}`}
        className="category-link"
      >
        {category.name}
      </Link>
      <RowTool
        label={`Edit ${category.name}`}
        icon={<EditOutlined aria-hidden />}
        disabled={!saved}
        onClick={() => {
          onEdit({ kind: 'category', category: required(saved) });
        }}
      />
      {saved && <CategoryMenu category={category} saved={saved} tools={tools} />}
    </Flex>
  );
}

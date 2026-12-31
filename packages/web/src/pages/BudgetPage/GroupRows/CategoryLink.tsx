import { Flex } from 'antd';
import { Link } from 'react-router';
import { getCategoryMonthLink } from '#src/lib/search-link.ts';
import { CategoryMenu } from './CategoryMenu.tsx';
import type { RowProperties } from './row-tools.ts';

export function CategoryLink({ category, tools }: RowProperties) {
  return (
    <Flex gap={4} align="center">
      <Link to={getCategoryMonthLink(category.name, tools.month)} aria-label={`Activity in ${category.name}`} className="category-link">
        {category.name}
      </Link>
      <CategoryMenu category={category} tools={tools} />
    </Flex>
  );
}

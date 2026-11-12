import { PaginationParser } from './pagination.parser';
import { createPagination, mapPagination } from './pagination.types';

describe('PaginationParser', () => {
  it('serializes as { data, pagination } from a Pagination<T>', () => {
    const parsed = new PaginationParser(createPagination([{ id: 1 }, { id: 2 }], 2, 2, 5));

    expect(JSON.parse(JSON.stringify(parsed))).toEqual({
      data: [{ id: 1 }, { id: 2 }],
      pagination: { page: 2, pageSize: 2, pageCount: 3, total: 5 },
    });
  });

  it('defaults pageCount and total to 0 when the meta does not include them', () => {
    const parsed = new PaginationParser({ items: [], meta: { itemCount: 0, itemsPerPage: 10, currentPage: 1 } });

    expect(parsed.pagination).toEqual({ page: 1, pageSize: 10, pageCount: 0, total: 0 });
  });

  it('maps items keeping the meta', () => {
    const mapped = mapPagination(createPagination([1, 2], 1, 10, 2), (n) => n * 10);

    expect(new PaginationParser(mapped).data).toEqual([10, 20]);
  });
});

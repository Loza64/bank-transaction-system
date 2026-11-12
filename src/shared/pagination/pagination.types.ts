export interface IPaginationMeta {
  itemCount: number;
  totalItems?: number;
  itemsPerPage: number;
  totalPages?: number;
  currentPage: number;
}

export interface Pagination<T, M = IPaginationMeta> {
  items: T[];
  meta: M;
}

export const createPagination = <T>(items: T[], page: number, pageSize: number, total: number): Pagination<T> => ({
  items,
  meta: {
    itemCount: items.length,
    totalItems: total,
    itemsPerPage: pageSize,
    totalPages: Math.ceil(total / pageSize),
    currentPage: page,
  },
});

export const mapPagination = <T, U>(pagination: Pagination<T>, mapper: (item: T) => U): Pagination<U> => ({
  items: pagination.items.map(mapper),
  meta: pagination.meta,
});

export interface ListParams {
  page: number;
  pageSize: number;
  search?: string;
}

export interface SoftDeleteListParams extends ListParams {
  deleted: boolean;
}

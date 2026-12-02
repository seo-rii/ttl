export interface Filters {
	search: string;
	/** Department id from the catalog's deptMap, or null for all. */
	dept: string | null;
	type: string | null;
	/** Index into SORT_MODES. */
	sortMode: number;
}

export const emptyFilters = (): Filters => ({ search: '', dept: null, type: null, sortMode: 0 });

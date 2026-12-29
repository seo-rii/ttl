export interface Filters {
	search: string;
	/** Department id from the catalog's deptMap, or null for all. */
	dept: string | null;
	type: string | null;
	/** Leave out what meets at the same time as a course on the timetable. */
	fits: boolean;
	/** Leave out what has no class time yet, or never gets one, such as thesis research. */
	timed: boolean;
	/** Index into SORT_MODES. */
	sortMode: number;
}

export const emptyFilters = (): Filters => ({ search: '', dept: null, type: null, fits: false, timed: false, sortMode: 0 });

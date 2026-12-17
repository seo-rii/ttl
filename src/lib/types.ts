import type { TimeSlot } from './time.js';

export interface Lecture {
	code?: string;
	old?: string | null;
	group?: string;
	dept?: number;
	title: string;
	type?: string;
	prof?: string[];
	where?: string;
	time: TimeSlot[];
	credit: number;
	au?: number;
	kcode?: string | null;
	cap?: number;
	reg?: number;
	custom?: boolean;
	[key: string]: unknown;
}

export interface Catalog {
	data: Lecture[];
	version: string;
	deptMap: Record<string, string>;
}

/** `[start, end]` in minutes since midnight. */
export type Segment = [number, number];

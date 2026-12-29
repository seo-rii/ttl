import campus from '#school/campus.ts';

export interface BuildingPart {
	height: number;
	roof: string;
	/** The outline is a curve rather than straight walls. */
	round?: boolean;
	/** A courtyard in the roof. */
	hole?: string;
}

export interface Building {
	/** As the catalog writes it, "E3-1". Absent for buildings that only fill in the picture. */
	code?: string;
	parts: BuildingPart[];
}

export interface Landmark {
	name: readonly [ko: string, en: string];
	kind: 'hill' | 'water' | 'road' | 'gate';
	x: number;
	y: number;
	/** In degrees, for the name of a road. */
	turn?: number;
}

/** What lies on the ground, drawn in this order. Shapes are closed outlines. */
export interface Ground {
	/** The outlines come from a survey, so they are drawn as they are, with their corners a little rounded, instead of as curves. */
	traced?: boolean;
	/** The campus itself, which can be in several places. Only the water and the roads are drawn outside it. */
	land: string[];
	/** Woods. Their middle is drawn lighter, as the top of a hill. */
	hills?: string[];
	/** Woods without a lighter middle. */
	woods?: string[];
	/** "x,y,radius" for each. Drawn in two shades, every other one. */
	trees?: string;
	parking?: string[];
	grass?: string[];
	courts?: string[];
	/** Running tracks. What is inside them is grass. */
	tracks?: string[];
	/** The middle of a running track with a football pitch, of one size. */
	stadiums?: { x: number; y: number }[];
	water?: string[];
	roads?: { width: number; path: string }[];
}

/**
 * The drawing of a campus. Coordinates are "x,y" pairs in map units, seen from the south at an angle:
 * a building is the outline of its roof, and its walls hang `height` units below it.
 */
export interface Campus {
	width: number;
	height: number;
	/** Back to front: each one may cover part of those before it. */
	buildings: Building[];
	/** What the buildings are called, by code. */
	names: Partial<Record<string, readonly [ko: string, en: string]>>;
	/** Buildings that are drawn as a part of another one, by code. Their rooms are listed with that. */
	within?: Record<string, string>;
	ground: Ground;
	landmarks: Landmark[];
	/** Whom the map has to name as the source of its data. */
	attribution?: { text: string; href: string };
}

export const { width: WIDTH, height: HEIGHT, buildings: BUILDINGS, names: NAMES, within: WITHIN = {}, ground: GROUND, landmarks: LANDMARKS, attribution: ATTRIBUTION } = campus;

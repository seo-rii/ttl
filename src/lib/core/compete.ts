interface Enrollment {
	cap?: number;
	reg?: number;
}

/** Colour stops for registration / capacity ratios. */
const STOPS: [ratio: number, color: string][] = [
	[0, '#8ae7f3'],
	[0.6, '#adee5d'],
	[1, '#f9f871'],
	[2, '#f97171']
];

export function competitionRatio(lecture: Enrollment) {
	return lecture.cap ? (lecture.reg || 0) / lecture.cap : 0;
}

export function formatCompetition(lecture: Enrollment) {
	if (!lecture.cap || !lecture.reg) return ' - ';
	const ratio = competitionRatio(lecture);
	return ratio < 0.1 ? '<0.1' : ratio.toFixed(1);
}

/** CSS colour for a competition ratio, blended into `base` by `weight` percent. */
export function competitionColor(ratio: number, { base, weight }: { base: string; weight: number }) {
	if (!ratio) return base;
	if (ratio < 0.1) return `color-mix(in srgb, ${STOPS[0][1]}, ${base} ${ratio * 10}%)`;
	for (let i = 1; i < STOPS.length; i++) {
		const [from, fromColor] = STOPS[i - 1],
			[to, toColor] = STOPS[i];
		if (ratio < to) {
			const progress = ((ratio - from) / (to - from)) * 100;
			return `color-mix(in srgb, color-mix(in srgb, ${fromColor}, ${toColor} ${progress}%), ${base} ${weight}%)`;
		}
	}
	return `color-mix(in srgb, ${STOPS[STOPS.length - 1][1]}, ${base} ${weight}%)`;
}

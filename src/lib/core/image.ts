/** Runs `load` when its result is first needed and keeps it. A failure is not kept, so the next call tries again. */
export function once<T>(load: () => Promise<T>) {
	let result: Promise<T> | null = null;
	return () => (result ??= load().catch((error) => {
		result = null;
		throw error;
	}));
}

/** The result of `work`, or an error if that takes longer than `ms`. */
export function within<T>(ms: number, work: Promise<T>) {
	let timer: ReturnType<typeof setTimeout>;
	const late = new Promise<never>((_, fail) => (timer = setTimeout(() => fail(new Error(`Not done after ${ms} ms`)), ms)));
	return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** The largest canvas Safari draws on, in pixels. */
const MAX_PIXELS = 4096 * 4096;

/** How many pixels of the image go on one CSS pixel. A page that is zoomed in has a ratio far above any screen's. */
export function imageScale(width: number, height: number, ratio: number) {
	return Math.min(Math.max(2, Math.min(ratio, 4)), Math.sqrt(MAX_PIXELS / (width * height)));
}

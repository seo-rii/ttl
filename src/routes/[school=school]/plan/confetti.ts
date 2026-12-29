import { courseTone } from '#lib/core/palette.ts';

/** In seconds. */
const LONGEST = 2.8;
const FADE = 0.5;
/** In px per second, per second. */
const GRAVITY = 950;

const between = (from: number, to: number) => from + Math.random() * (to - from);

/** The wavy line of the bars, short enough to be a piece of paper. */
const squiggle = () => {
	const path = new Path2D();
	path.moveTo(-13, 0);
	for (let x = -12; x <= 13; x++) path.lineTo(x, 3.4 * Math.sin(((x + 13) / 13) * 2 * Math.PI));
	return path;
};

function strip() {
	const [width, height] = [between(8, 14), between(5, 7)];
	const path = new Path2D();
	path.roundRect(-width / 2, -height / 2, width, height, 2);
	return path;
}

function dot() {
	const path = new Path2D();
	path.arc(0, 0, between(3, 4.4), 0, 2 * Math.PI);
	return path;
}

/** Pieces of paper in `colours`, front and back, that are thrown up all along the lower edge of `from`, left to right. */
function cut(from: DOMRect, colours: string[][]) {
	const count = Math.round(Math.min(140, Math.max(80, 57 + innerWidth / 17)));
	return Array.from({ length: count }, (_, i) => {
		const place = Math.random();
		const line = i % 8 === 0;
		return {
			line,
			path: line ? squiggle() : i % 4 === 1 ? dot() : strip(),
			colours: colours[i % colours.length],
			x: from.left + 20 + place * (from.width - 40),
			y: Math.max(0, from.bottom - 32),
			across: (place - 0.5) * 260 + between(-230, 230),
			up: -between(240, 780),
			drag: between(2.2, 3.4),
			sway: between(8, 26),
			pace: between(2.4, 4.6),
			spin: between(-3, 3),
			tumble: between(5, 11),
			phase: between(0, 2 * Math.PI),
			start: place * 0.25 + between(0, 0.12),
			life: between(2, LONGEST - 0.37)
		};
	});
}

/**
 * Throws confetti from an element of the page, over everything else. It is gone after three seconds, when the tab is
 * hidden, or when `signal` says so.
 */
export function celebrate(from: DOMRect, hues: number[], signal: AbortSignal) {
	if (signal.aborted || document.hidden) return;
	const canvas = document.createElement('canvas');
	const context = canvas.getContext('2d');
	if (!context) return;
	const scale = Math.min(2, devicePixelRatio);
	canvas.width = innerWidth * scale;
	canvas.height = innerHeight * scale;
	canvas.setAttribute('aria-hidden', 'true');
	canvas.style.cssText = `position:fixed;left:0;top:0;width:${innerWidth}px;height:${innerHeight}px;z-index:1000000000;pointer-events:none`;
	document.body.append(canvas);

	// The page knows which theme is on, a canvas does not.
	const resolve = (colour: string) => {
		canvas.style.color = colour;
		return getComputedStyle(canvas).color;
	};
	const pieces = cut(from, hues.map((hue) => [
		resolve(courseTone(hue, [0.8, 0.115], [0.8, 0.105])),
		resolve(courseTone(hue, [0.72, 0.125], [0.69, 0.115]))
	]));
	context.lineWidth = 3.4;
	context.lineCap = 'round';

	let begin = 0;
	let frame = requestAnimationFrame(function draw(now) {
		begin ||= now;
		const time = (now - begin) / 1000;
		if (time > LONGEST) return stop();
		frame = requestAnimationFrame(draw);
		context.setTransform(1, 0, 0, 1, 0, 0);
		context.clearRect(0, 0, canvas.width, canvas.height);
		for (const { line, path, colours, x, y, across, up, drag, sway, pace, spin, tumble, phase, start, life } of pieces) {
			const age = time - start;
			if (age < 0 || age > life) continue;
			// Where air slows a piece down until it falls evenly. Straight from its age, so frames may come at any rate.
			const slowed = (1 - Math.exp(-drag * age)) / drag;
			const fall = GRAVITY / drag;
			const face = Math.cos(tumble * age + phase);
			context.setTransform(scale, 0, 0, scale,
				(x + across * slowed + sway * Math.sin(pace * age + phase) * Math.min(1, age)) * scale,
				(y + fall * age + (up - fall) * slowed) * scale);
			context.rotate(spin * age + phase);
			context.globalAlpha = Math.min(1, (life - age) / FADE);
			if (line) {
				context.strokeStyle = colours[0];
				context.stroke(path);
			} else {
				context.scale(1, face);
				context.fillStyle = colours[face > 0 ? 0 : 1];
				context.fill(path);
			}
		}
	});

	function stop() {
		cancelAnimationFrame(frame);
		canvas.remove();
		document.removeEventListener('visibilitychange', stop);
		signal.removeEventListener('abort', stop);
	}
	document.addEventListener('visibilitychange', stop);
	signal.addEventListener('abort', stop);
}

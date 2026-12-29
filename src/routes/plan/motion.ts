import { prefersReducedMotion } from 'svelte/motion';

interface Goal {
	/** Where the line ends, from 0 to 1. */
	position: number;
	/** Without waves, as nothing is missing any more. */
	flat: boolean;
	/** Without movement, for an image. */
	still?: boolean;
}

/** A value on a spring. */
class Spring {
	value: number;
	speed = 0;

	constructor(value: number) {
		this.value = value;
	}

	/** Returns whether it has arrived. */
	move(goal: number, seconds: number) {
		// In small steps, also after a slow frame.
		for (let left = seconds; left > 0; left -= 0.016) {
			const step = Math.min(left, 0.016);
			this.speed += (-200 * (this.value - goal) - 1.6 * Math.sqrt(200) * this.speed) * step;
			this.value += this.speed * step;
		}
		if (Math.abs(this.value - goal) < 0.0005 && Math.abs(this.speed) < 0.01) this.jump(goal);
		return this.value === goal;
	}

	jump(goal: number) {
		this.value = goal;
		this.speed = 0;
	}
}

/** Moves the wavy line of a progress bar: its end to a new place, the waves along it, and their height as they come and go. */
export class LineMotion {
	#grows: boolean;
	#position?: Spring;
	#height?: Spring;

	/** A line that `grows` starts from 0, and waits out of view with what it has yet to grow. Others appear where they belong. */
	constructor({ grows = false } = {}) {
		this.#grows = grows;
	}

	/**
	 * Calls `draw` with the place of the end, the height of the waves (0 to 1) and the time: once, and then for each
	 * frame until the line is at rest or out of view. Returns how to stop that.
	 */
	run(root: Element, { position: goal, flat, still }: Goal, draw: (position: number, height: number, time: number) => void) {
		const grows = this.#grows;
		const full = flat ? 0 : 1;
		const position = (this.#position ??= new Spring(grows ? 0 : goal));
		const height = (this.#height ??= new Spring(full));
		function jump(time: number) {
			position.jump(goal);
			height.jump(full);
			draw(goal, full, time);
		}
		if (still || prefersReducedMotion.current) return jump(0);

		let frame = 0;
		let last = 0;
		function step(time: number) {
			frame = requestAnimationFrame(step);
			// 60 frames a second are plenty for a slow wave, also on a faster screen.
			if (time - last < 10) return;
			const seconds = last ? Math.min(1, (time - last) / 1000) : 0;
			last = time;
			const arrived = position.move(goal, seconds);
			const settled = height.move(full, seconds);
			draw(position.value, height.value, time);
			if (arrived && settled && (flat || !goal)) cancelAnimationFrame(frame);
		}
		draw(position.value, height.value, performance.now());
		const observer = new IntersectionObserver((entries) => {
			cancelAnimationFrame(frame);
			last = 0;
			if (entries.at(-1)?.isIntersecting) frame = requestAnimationFrame(step);
			else if (!grows) jump(performance.now());
		});
		observer.observe(root);
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
		};
	}
}

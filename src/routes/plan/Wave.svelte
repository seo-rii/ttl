<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';

	let { value, label, still = false }: {
		value: number;
		label: string;
		/** Without movement, for an image. */
		still?: boolean;
	} = $props();

	/** Ends of the line in the viewBox, leaving room for its round caps. */
	const INSET = 6;
	let width = $state(0);
	// Two fixed scales instead of the exact width: the wave then never reflows while resizing.
	let scale = $derived(width && width < 700 ? 350 : 1000);
	let goal = $derived(Math.min(1, Math.max(0, value || 0)));
	let line = $state<SVGPathElement>();
	let root = $state<HTMLDivElement>();
	let position = 0;
	let speed = 0;

	const point = (progress: number, size: number) => INSET + (size - INSET * 2) * progress;

	/** A sine that grows out of the start and settles again before the end. */
	function wave(progress: number, phase: number, size: number) {
		const end = point(progress, size);
		let path = 'M' + INSET + ' 14';
		for (let x = INSET; x < end; x += 5) {
			const height = 5.5 * Math.min(1, (x - INSET) / 40, (end - x) / 30 + 0.15);
			path += 'L' + x + ' ' + (14 + height * Math.sin((x / 42) * 2 * Math.PI - phase)).toFixed(2);
		}
		return path + 'L' + end.toFixed(2) + ' 14';
	}

	$effect(() => {
		if (!line || !root) return;
		const path = line;
		const size = scale;
		if (still || prefersReducedMotion.current) {
			position = goal;
			path.setAttribute('d', wave(goal, 0, size));
			return;
		}
		let frame = 0;
		let last = 0;
		function step(time: number) {
			const elapsed = last ? Math.min(0.032, (time - last) / 1000) : 0;
			last = time;
			speed += (-200 * (position - goal) - 1.6 * Math.sqrt(200) * speed) * elapsed;
			position += speed * elapsed;
			path.setAttribute('d', wave(position, time / 420, size));
			frame = requestAnimationFrame(step);
		}
		// Off screen, e.g. in the other view on phones, it does not need to move.
		const observer = new IntersectionObserver((entries) => {
			cancelAnimationFrame(frame);
			last = 0;
			if (entries.at(-1)?.isIntersecting) frame = requestAnimationFrame(step);
		});
		observer.observe(root);
		return () => {
			observer.disconnect();
			cancelAnimationFrame(frame);
		};
	});
</script>

<div class="wave" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(goal * 100)}
	bind:clientWidth={width} bind:this={root}>
	<span class="glow" style:--progress={goal}></span>
	<svg viewBox="0 0 {scale} 28" preserveAspectRatio="none" aria-hidden="true">
		<path class="track" d="M{INSET} 14H{scale - INSET}" />
		<path d={wave(0, 0, 1000)} bind:this={line} />
	</svg>
</div>

<style>
	.wave {
		position: relative;
		height: 28px;
	}

	svg {
		position: relative;
		display: block;
		width: 100%;
		height: 100%;
		overflow: visible;
	}

	path {
		fill: none;
		stroke: var(--primary);
		stroke-width: 8;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.track {
		stroke: var(--track);
	}

	.glow {
		position: absolute;
		inset: 5px auto 0 -2px;
		width: calc(var(--progress) * 100%);
		border-radius: 17px;
		background: var(--progress-glow);
		opacity: var(--progress-glow-opacity);
		filter: blur(9px);
		transition: width var(--move-slow);
	}
</style>

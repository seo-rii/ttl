<script lang="ts">
	import { LineMotion } from './motion.ts';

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
	const motion = new LineMotion({ grows: true });

	const point = (progress: number, size: number) => INSET + (size - INSET * 2) * progress;

	/** A sine that grows out of the start and settles again before the end. */
	function wave(progress: number, height: number, phase: number, size: number) {
		const end = point(progress, size);
		let path = 'M' + INSET + ' 14';
		for (let x = INSET; x < end; x += 5) {
			const swing = 5.5 * height * Math.min(1, (x - INSET) / 40, (end - x) / 30 + 0.15);
			path += 'L' + x + ' ' + (14 + swing * Math.sin((x / 42) * 2 * Math.PI - phase)).toFixed(2);
		}
		return path + 'L' + end.toFixed(2) + ' 14';
	}

	$effect(() => {
		if (!line || !root) return;
		const path = line;
		const size = scale;
		return motion.run(root, { position: goal, flat: goal === 1, still }, (position, height, time) => {
			path.setAttribute('d', wave(position, height, time / 420, size));
		});
	});
</script>

<div class="wave" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(goal * 100)}
	bind:clientWidth={width} bind:this={root}>
	<span class="glow" style:--progress={goal}></span>
	<svg viewBox="0 0 {scale} 28" preserveAspectRatio="none" aria-hidden="true">
		<path class="track" d="M{INSET} 14H{scale - INSET}" />
		<path d={wave(0, 0, 0, 1000)} bind:this={line} />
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

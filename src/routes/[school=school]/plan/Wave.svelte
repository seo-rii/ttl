<script lang="ts">
	import { LineMotion } from './motion.ts';

	let { value, label, still = false }: {
		/** Undefined if nobody knows how far it is. Then the track is all there is. */
		value?: number;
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
	let full = $derived(goal === 1);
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
		return motion.run(root, { position: goal, flat: full, still }, (position, height, time) => {
			path.setAttribute('d', wave(position, height, time / 420, size));
		});
	});
</script>

<div class="wave" class:full class:still role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100}
	aria-valuenow={value === undefined ? undefined : full ? 100 : Math.min(99, Math.round(goal * 100))} bind:clientWidth={width} bind:this={root}>
	<span class="glow" style:--progress={goal}></span>
	<svg viewBox="0 0 {scale} 28" preserveAspectRatio="none" aria-hidden="true">
		<path class="track" d="M{INSET} 14H{scale - INSET}" />
		{#if value !== undefined}<path d={wave(0, 0, 0, 1000)} bind:this={line} />{/if}
	</svg>
	{#if full}<span class="colours" style:--end="{(INSET / scale) * 100}%"></span>{/if}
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

	/* As long and thick as the full line, which they run along and then stand in for. */
	.colours {
		position: absolute;
		inset: 10px calc(var(--end) - 4px);
		border-radius: 4px;
		background: var(--colours);
	}

	.full {
		--colours: linear-gradient(
			in oklab 90deg,
			oklch(0.72 calc(0.11 * var(--tint)) calc(var(--hue) - 6 * var(--lean))),
			oklch(0.725 calc(0.12 * var(--tint)) calc(var(--hue) + 22 * var(--lean))),
			oklch(0.76 calc(0.11 * var(--tint)) calc(var(--hue) + 62 * var(--lean))),
			oklch(0.83 calc(0.08 * var(--tint)) calc(var(--hue) + 112 * var(--lean)))
		);

		path {
			stroke: transparent;
		}
	}

	@media (prefers-reduced-motion: no-preference) {
		.full:not(.still) {
			.colours {
				animation: run 1300ms cubic-bezier(0.4, 0, 0.2, 1) 300ms backwards;
			}

			path {
				transition: stroke 0s 1600ms;
			}
		}
	}

	@keyframes run {
		from {
			clip-path: inset(0 100% 0 0 round 4px);
		}

		to {
			clip-path: inset(0 round 4px);
		}
	}

	.glow {
		position: absolute;
		inset: 5px auto 0 -2px;
		width: calc(var(--progress) * 100%);
		border-radius: 17px;
		background: var(--colours, var(--progress-glow));
		opacity: var(--progress-glow-opacity);
		filter: blur(9px);
		transition: width var(--move-slow);
	}
</style>

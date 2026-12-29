<script lang="ts">
	import { LineMotion } from './motion.ts';
	import { outline, WAVE_LENGTH } from './outline.ts';

	/** Progress in the colour of the `course` element around it, on coloured sand that spills over. */
	let { value, done, still = false }: {
		value: number;
		/** Nothing is missing any more, so the wavy line becomes a calm, straight bar. */
		done: boolean;
		/** Without movement, for an image. */
		still?: boolean;
	} = $props();

	/** Of the wavy line. A straight one is as thick as the bar. */
	const THICKNESS = 6.5;
	/** How long the waves take to move on by one, in ms. */
	const PERIOD = 1100;
	let goal = $derived(Math.min(1, Math.max(0, value || 0)));
	let width = $state(0);
	let size = $state(0);
	let root = $state<HTMLSpanElement>();
	let fill = $state<HTMLSpanElement>();
	const motion = new LineMotion();

	$effect(() => {
		if (!root || !fill || !width) return;
		const { style } = root;
		const line = fill.style;
		return motion.run(root, { position: goal, flat: done, still }, (position, height, time) => {
			const exact = Math.min(1, Math.max(0, position)) * width;
			// Long enough to look like a wave rather than a dot.
			const end = Math.max(exact, Math.min(20, 4 * exact));
			style.setProperty('--end', end + 'px');
			style.setProperty('--wave', String(height));
			// A line that stands still starts upwards.
			const shift = ((time / PERIOD + 0.65) % 1) * WAVE_LENGTH;
			line.clipPath = height && end
				? `path("${outline(end, THICKNESS + (size - THICKNESS) * (1 - height), height, shift, [3, size / 2 + 3])}")`
				: '';
		});
	});
</script>

<span class="meter" aria-hidden="true" bind:clientWidth={width} bind:clientHeight={size} bind:this={root}>
	<span class="glow"></span>
	<span class="sand"><span><span class="glow"></span></span></span>
	<span class="track"></span>
	<span class="fill" class:done bind:this={fill}><span class="noise"></span></span>
</span>

<style>
	.meter {
		position: relative;
		display: block;
		width: 100%;
		height: 10px;
	}

	.glow {
		position: absolute;
		left: 0;
		top: 1px;
		width: var(--end, 0);
		height: 13px;
		border-radius: 7px;
		background: var(--course-glow-grain);
		filter: blur(7px);
		opacity: var(--bar-glow-opacity);
		pointer-events: none;
	}

	.sand {
		position: absolute;
		inset: -24px;
		opacity: var(--bar-grain-opacity);
		pointer-events: none;
		mask: var(--texture-sand) 0 0 / 320px;

		> span {
			position: absolute;
			inset: 24px;
		}

		.glow {
			opacity: 1;
		}
	}

	/* As thin as the line while that is wavy. */
	.track {
		position: absolute;
		inset: calc(var(--wave, 1) * (50% - 3px)) 0;
		border-radius: 6px;
		background: var(--fill);
	}

	/* The bar and 3px around it, with room for the waves. */
	.fill {
		position: absolute;
		inset: -3px auto -3px -3px;
		width: calc(var(--end, 0px) + 6px);
		clip-path: inset(3px round 6px);
		background: var(--course-tint);

		/* A layer of its own: each frame would otherwise blur the glow below it again. */
		&:not(.done) {
			will-change: transform;
		}
	}

	.noise {
		position: absolute;
		inset: 0;
		background: var(--course-noise);
		opacity: var(--bar-noise-opacity);
		mask: var(--texture-sand) 3px 3px / 320px, linear-gradient(90deg, #0005, #000);
		mask-composite: intersect;
	}

	@media (min-width: 1100px) {
		.meter {
			height: 12px;
		}
	}
</style>

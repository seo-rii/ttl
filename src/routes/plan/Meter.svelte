<script lang="ts">
	/** Progress in the colour of the `course` element around it, on coloured sand that spills over. */
	let { value }: { value: number } = $props();
	let width = $derived(Math.min(1, Math.max(0, value || 0)) * 100 + '%');
</script>

<span class="meter" aria-hidden="true">
	<span class="glow" style:width></span>
	<span class="sand"><span><span class="glow" style:width></span></span></span>
	<span class="bar">
		<span class="fill" style:width><span class="noise"></span></span>
	</span>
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
		top: 2px;
		height: 22px;
		border-radius: 11px;
		background: var(--course-glow-grain);
		filter: blur(12px);
		opacity: var(--bar-glow-opacity);
		pointer-events: none;
		transition: width var(--move-slow);
	}

	.sand {
		position: absolute;
		inset: -36px;
		opacity: var(--bar-grain-opacity);
		pointer-events: none;
		mask: var(--texture-sand) 0 0 / 320px;

		> span {
			position: absolute;
			inset: 36px;
		}

		.glow {
			opacity: 1;
		}
	}

	.bar {
		position: absolute;
		inset: 0;
		border-radius: 6px;
		background: var(--fill);
		overflow: hidden;
	}

	.fill {
		position: relative;
		display: block;
		height: 100%;
		border-radius: 6px;
		background: var(--course-tint);
		overflow: hidden;
		transition: width var(--move-slow);
	}

	.noise {
		position: absolute;
		inset: 0;
		background: var(--course-noise);
		opacity: var(--bar-noise-opacity);
		mask: var(--texture-sand) 0 0 / 320px, linear-gradient(90deg, #0005, #000);
		mask-composite: intersect;
	}

	@media (min-width: 1100px) {
		.meter {
			height: 12px;
		}
	}
</style>

<script lang="ts">
	import { fade } from 'svelte/transition';
	import { roofStops, wallStops } from '../../campus/paint.ts';
	import type { BuildingShape, PartShape } from '../../campus/shapes.ts';
	import type { Marked } from './CampusMap.svelte';

	interface Props {
		/** Of the whole map. */
		width: number;
		height: number;
		shapes: BuildingShape[];
		marked: Map<string, Marked>;
	}

	let { width, height, shapes, marked }: Props = $props();

	const id = $props.id();
</script>

{#snippet gradient(name: string, stops: string[], [x1, y1, x2, y2]: number[])}
	<linearGradient id="{id}-{name}" gradientUnits="userSpaceOnUse" {x1} {y1} {x2} {y2}>
		{#each stops as colour, i}<stop offset={i / 2} style:stop-color={colour} />{/each}
	</linearGradient>
{/snippet}

{#snippet faces(parts: PartShape[], code?: string)}
	{#each parts as { walls, floors, roof, hole }}
		{#each walls as wall, side}
			{#if wall}
				<path class="wall side-{side}" d={wall} fill={code && `url(#${id}-wall-${code})`} stroke={code && `url(#${id}-wall-${code})`} />
				{#if code && side}<path class="shade side-{side}" d={wall} />{/if}
			{/if}
		{/each}
		{#if floors}<path class="floors" d={floors} />{/if}
		<path class="roof" d={roof} fill={code && `url(#${id}-roof-${code})`} stroke={code && `url(#${id}-roof-${code})`} />
		{#if hole}<path class="hole" d={hole} />{/if}
	{/each}
{/snippet}

<svg viewBox="0 0 {width} {height}" aria-hidden="true">
	{#each shapes as { code, box, parts }}
		{@const mark = code && marked.get(code)}
		<g data-code={code} class={{ marked: mark }}>
			{@render faces(parts)}
			{#if code && mark}
				<g class={{ lit: true, preview: mark.preview }} transition:fade={{ duration: 320 }}>
					<defs>
						{@render gradient(`roof-${code}`, roofStops(mark.hues), box)}
						{@render gradient(`wall-${code}`, wallStops(mark.hues), [box[0], 0, box[2], 0])}
					</defs>
					{@render faces(parts, code)}
				</g>
			{/if}
		</g>
	{/each}
</svg>

<style>
	.marked {
		cursor: pointer;
	}

	.preview {
		opacity: 0.86;
	}

	.wall,
	.roof {
		stroke-width: 2.4;
		stroke-linejoin: round;
	}

	/* A lit building takes its fill from the gradient in the attribute. */
	g:not(.lit) > .roof {
		--face: light-dark(#fff, oklch(0.42 0.028 274));
		fill: var(--face);
		stroke: var(--face);
	}

	g:not(.lit) > .wall {
		fill: var(--face);
		stroke: var(--face);

		&.side-0 {
			--face: light-dark(oklch(0.905 0.024 275), oklch(0.35 0.028 274));
		}

		&.side-1 {
			--face: light-dark(oklch(0.88 0.03 275), oklch(0.325 0.028 274));
		}

		&.side-2 {
			--face: light-dark(oklch(0.845 0.036 275), oklch(0.295 0.026 274));
		}
	}

	.shade {
		fill: #14162a08;

		&.side-2 {
			fill: #14162a1a;
		}
	}

	.floors {
		fill: none;
		stroke: light-dark(#5f6cb81f, #ffffff12);
		stroke-width: 1.3;

		.lit > & {
			stroke: light-dark(#ffffff47, #ffffff1c);
		}
	}

	.hole {
		fill: light-dark(oklch(0.9 0.026 275), oklch(0.3 0.026 274));
	}
</style>

<script lang="ts">
	import type { Campus } from '../../campus/drawing.ts';
	import { curve, parsePoints, roundedLine, roundedPolygon, type Point } from '../../campus/shapes.ts';

	let { campus }: { campus: Campus } = $props();

	const id = $props.id();
	// A map is only ever of one campus.
	// svelte-ignore state_referenced_locally
	const { width: mapWidth, height: mapHeight, ground } = campus;

	/** The outline drawn towards its middle and a little up, for the lighter top of a hill. */
	function shrink(points: Point[], scale: number, rise: number): Point[] {
		const middle = [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
		return points.map(([x, y]) => [middle[0] + (x - middle[0]) * scale, middle[1] + (y - middle[1]) * scale - rise]);
	}

	const outline = (list: string, tension: number) =>
		ground.traced ? roundedPolygon(parsePoints(list), 14) : curve(parsePoints(list), { closed: true, tension });

	const land = ground.land.map((shore) => outline(shore, 0.5)).join('');
	const hills = (ground.hills ?? []).map((hill) => ({
		slope: outline(hill, 0.9),
		top: curve(shrink(parsePoints(hill), 0.62, 6), { closed: true, tension: 0.9 })
	}));
	const woods = (ground.woods ?? []).map((wood) => outline(wood, 0.7));
	const trees = (ground.trees?.split(' ') ?? []).map((tree) => tree.split(',').map(Number));
	const rounded = (lists: string[] = [], radius: number) => lists.map((list) => roundedPolygon(parsePoints(list), radius));
	const parking = rounded(ground.parking, 6);
	const grass = rounded(ground.grass, 10);
	const courts = rounded(ground.courts, ground.traced ? 4 : 10);
	const tracks = (ground.tracks ?? []).map((track) => outline(track, 0.9));
	const water = (ground.water ?? []).map((shore) => outline(shore, 0.8));
	const roads = (ground.roads ?? []).map(({ width, path }) => ({ width, path: (ground.traced ? roundedLine : curve)(parsePoints(path)) }));
	/** The campus is seen at an angle, which makes everything on the ground this much taller. */
	const TILT = 1.62;
</script>

<svg viewBox="0 0 {mapWidth} {mapHeight}" aria-hidden="true">
	<defs>
		<clipPath id="{id}-land"><path d={land} /></clipPath>
		<linearGradient id="{id}-hill" x2="0.5" y2="1">
			<stop class="hill-from" /><stop class="hill-to" offset="1" />
		</linearGradient>
		<linearGradient id="{id}-pond" y1="1" x2="1" y2="0">
			<stop class="pond-from" /><stop class="pond-to" offset="1" />
		</linearGradient>
	</defs>
	<path class="land" d={land} />
	<g clip-path="url(#{id}-land)">
		{#each hills as { slope }}<path d={slope} fill="url(#{id}-hill)" />{/each}
		{#each hills as { top }}<path class="hilltop" d={top} />{/each}
		{#each woods as wood}<path class="wood" d={wood} />{/each}
		{#each trees as [x, y, radius], i}
			<ellipse class={i % 2 ? 'tree other' : 'tree'} cx={x} cy={y} rx={radius} ry={radius * 0.86} />
		{/each}
		{#each parking as lot}<path class="parking" d={lot} />{/each}
		{#each grass as lawn}<path class="grass" d={lawn} />{/each}
		{#each courts as court}<path class="court" d={court} />{/each}
		{#each tracks as track}<path class="lane" d={track} />{/each}
		{#each ground.stadiums ?? [] as { x, y }}
			<g transform="translate({x} {y}) scale(1 {TILT}) rotate(-14)">
				<rect class="track" x="-96" y="-96" width="192" height="192" rx="92" />
				<rect class="grass" x="-68" y="-68" width="136" height="136" rx="62" />
				<path class="marking" d="M-42 -52h84a4 4 0 0 1 4 4v96a4 4 0 0 1 -4 4h-84a4 4 0 0 1 -4 -4v-96a4 4 0 0 1 4 -4zM-46 0h92" />
				<circle class="marking" r="15" />
			</g>
		{/each}
	</g>
	{#each water as shore}<path d={shore} fill="url(#{id}-pond)" />{/each}
	{#each roads as { width, path }}<path class="road" stroke-width={width} d={path} />{/each}
</svg>

<style>
	.land {
		fill: light-dark(oklch(0.95 calc(0.018 * var(--tint)) calc(var(--hue) + 7 * var(--lean))), oklch(0.25 calc(0.02 * var(--tint)) calc(var(--hue) + 6 * var(--lean))));
	}

	.hill-from {
		stop-color: light-dark(oklch(0.925 0.042 160), oklch(0.32 0.034 165));
	}

	.hill-to {
		stop-color: light-dark(oklch(0.9 0.05 172), oklch(0.285 0.032 178));
	}

	.hilltop {
		fill: light-dark(oklch(0.945 0.038 155 / 0.75), oklch(0.35 0.036 160 / 0.5));
	}

	.wood {
		fill: light-dark(oklch(0.915 0.046 164), oklch(0.305 0.033 170));
	}

	.tree {
		fill: light-dark(oklch(0.86 0.062 166), oklch(0.4 0.04 165));

		&.other {
			fill: light-dark(oklch(0.885 0.055 160), oklch(0.37 0.04 172));
		}
	}

	.pond-from {
		stop-color: light-dark(oklch(0.865 0.062 232), oklch(0.4 0.065 245));
	}

	.pond-to {
		stop-color: light-dark(oklch(0.85 0.07 255), oklch(0.42 0.07 262));
	}

	.road {
		fill: none;
		stroke: light-dark(#fff, oklch(0.325 calc(0.024 * var(--tint)) calc(var(--hue) + 6 * var(--lean))));
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.parking {
		fill: light-dark(oklch(0.935 calc(0.02 * var(--tint)) calc(var(--hue) + 7 * var(--lean))), oklch(0.28 calc(0.022 * var(--tint)) calc(var(--hue) + 6 * var(--lean))));
	}

	.grass {
		fill: light-dark(oklch(0.93 0.04 158), oklch(0.315 0.03 162));
	}

	.court {
		fill: light-dark(oklch(0.925 0.034 205), oklch(0.3 0.028 200));
	}

	.track {
		fill: light-dark(oklch(0.925 0.03 32), oklch(0.34 0.024 30));
	}

	/* The lanes around a pitch. */
	.lane {
		fill: light-dark(oklch(0.93 0.04 158), oklch(0.315 0.03 162));
		stroke: light-dark(oklch(0.925 0.03 32), oklch(0.34 0.024 30));
		stroke-width: 11;
	}

	.marking {
		fill: none;
		stroke: light-dark(#fff, #ffffff24);
		stroke-width: 2;
	}
</style>

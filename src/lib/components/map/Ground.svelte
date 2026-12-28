<script module lang="ts">
	import { COURTS, FIELD, HEIGHT, HILLS, LAND, PARKING, POND, ROADS, TRACK, TREES, WIDTH } from '../../campus/drawing.ts';
	import { curve, parsePoints, roundedPolygon, type Point } from '../../campus/shapes.ts';

	/** The outline drawn towards its middle and a little up, for the lighter top of a hill. */
	function shrink(points: Point[], scale: number, rise: number): Point[] {
		const middle = [0, 1].map((axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
		return points.map(([x, y]) => [middle[0] + (x - middle[0]) * scale, middle[1] + (y - middle[1]) * scale - rise]);
	}

	const outline = (list: string, tension: number) => curve(parsePoints(list), { closed: true, tension });

	const land = outline(LAND, 0.5);
	const hills = HILLS.map((hill) => ({
		slope: outline(hill, 0.9),
		top: curve(shrink(parsePoints(hill), 0.62, 6), { closed: true, tension: 0.9 })
	}));
	const trees = TREES.split(' ').map((tree) => tree.split(',').map(Number));
	const parking = PARKING.map((lot) => roundedPolygon(parsePoints(lot), 6));
	const field = roundedPolygon(parsePoints(FIELD), 10);
	const courts = COURTS.map((court) => roundedPolygon(parsePoints(court), 10));
	const pond = outline(POND, 0.8);
	const roads = ROADS.map(({ width, path }) => ({ width, path: curve(parsePoints(path)) }));
	/** The campus is seen at an angle, which makes everything on the ground this much taller. */
	const TILT = 1.62;
</script>

<script lang="ts">
	const id = $props.id();
</script>

<svg viewBox="0 0 {WIDTH} {HEIGHT}" aria-hidden="true">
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
		{#each trees as [x, y, radius], i}
			<ellipse class={i % 2 ? 'tree other' : 'tree'} cx={x} cy={y} rx={radius} ry={radius * 0.86} />
		{/each}
		{#each parking as lot}<path class="parking" d={lot} />{/each}
		<path class="grass" d={field} />
		{#each courts as court}<path class="court" d={court} />{/each}
		<g transform="translate({TRACK.x} {TRACK.y}) scale(1 {TILT}) rotate(-14)">
			<rect class="track" x="-96" y="-96" width="192" height="192" rx="92" />
			<rect class="grass" x="-68" y="-68" width="136" height="136" rx="62" />
			<path class="marking" d="M-42 -52h84a4 4 0 0 1 4 4v96a4 4 0 0 1 -4 4h-84a4 4 0 0 1 -4 -4v-96a4 4 0 0 1 4 -4zM-46 0h92" />
			<circle class="marking" r="15" />
		</g>
	</g>
	<path d={pond} fill="url(#{id}-pond)" />
	{#each roads as { width, path }}<path class="road" stroke-width={width} d={path} />{/each}
</svg>

<style>
	.land {
		fill: light-dark(oklch(0.95 0.018 275), oklch(0.25 0.02 274));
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
		stroke: light-dark(#fff, oklch(0.325 0.024 274));
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.parking {
		fill: light-dark(oklch(0.935 0.02 275), oklch(0.28 0.022 274));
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

	.marking {
		fill: none;
		stroke: light-dark(#fff, #ffffff24);
		stroke-width: 2;
	}
</style>

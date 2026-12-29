<script module lang="ts">
	/** What the map shows about a building with courses in it. */
	export interface Marked {
		hues: number[];
		/** Its only course is being pointed at in the list, but not chosen. */
		preview: boolean;
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { fade } from 'svelte/transition';
	import { Icon } from 'nunui';
	import CourseChip from '../CourseChip.svelte';
	import BuildingSheet from './BuildingSheet.svelte';
	import Buildings from './Buildings.svelte';
	import Ground from './Ground.svelte';
	import { getSchool } from '../../school.ts';
	import { getSettings } from '../../settings.svelte.ts';
	import { getPlanner } from '../../state/planner.svelte.ts';
	import { fill } from '../../string/fill.ts';
	import { meetingSummary } from '../../string/schedule.ts';
	import type { Campus } from '../../campus/drawing.ts';
	import { haloStyle } from '../../campus/paint.ts';
	import { visits, type Visit } from '../../campus/places.ts';
	import { boxesOf, codeLabels, shapesOf, spreadLabels, type Box, type Point } from '../../campus/shapes.ts';
	import {
		campusBox, centreOf, holdCampus, mapPoint, overlapArea, placeTags, reveal, toFrame, wholeCampus, zoomTo, type Camera, type Frame
	} from '../../campus/view.ts';
	import { sameLecture } from '../../core/lectures.ts';
	import { courseStyle } from '../../core/palette.ts';
	import { shortPlace } from '../../core/places.ts';
	import type { Lecture } from '../../core/types.ts';

	interface Props {
		campus: Campus;
		lectures: Lecture[];
		/** A course that is not chosen but pointed at in the list. */
		preview?: Lecture | null;
		/** A chosen course that is pointed at somewhere else on the page. */
		pointed?: Lecture | null;
		/** Show a building's courses in a bottom sheet instead of a popover. */
		mobile?: boolean;
		/** How much of the map the page covers at the top and at the bottom. */
		top: number;
		bottom: number;
		ondetails: (lecture: Lecture, anchor: HTMLElement) => void;
	}

	let { campus, lectures, preview = null, pointed = null, mobile = false, top, bottom, ondetails }: Props = $props();

	const CARD_WIDTH = 268;
	const school = getSchool();
	// A map is only ever of one campus.
	// svelte-ignore state_referenced_locally
	const shapes = shapesOf(campus.buildings), buildingBoxes = boxesOf(shapes), whole = campusBox(campus);
	const planner = getPlanner();
	const settings = getSettings();
	let l = $derived(settings.messages);

	let root = $state<HTMLElement>();
	let width = $state(0);
	let height = $state(0);
	let elsewhereHeight = $state(0);
	/** Null while the whole campus is in view. */
	let camera = $state.raw<Camera | null>(null);
	/** The map is following a finger, so it must not lag behind. */
	let following = $state(false);
	/** The campus has faded in. */
	let arrived = $state(false);
	/** The building whose courses are listed. */
	let opened = $state<string | null>(null);
	let hovered = $state<string | null>(null);
	/** The building whose tag, or the course in its card, that the pointer is on. */
	let tagged = $state<{ code: string; lecture?: Lecture } | null>(null);

	// A list of courses is not for another semester, nor for a building that has none left.
	$effect(() => {
		void planner.catalog;
		opened = null;
	});
	$effect(() => {
		if (opened && !buildings.has(opened)) opened = null;
	});

	let extra = $derived(preview && !lectures.some((lecture) => sameLecture(lecture, preview)) ? preview : null);
	let shown = $derived(extra ? [...lectures, extra] : lectures);
	let buildings = $derived(visits(shown, school, campus));
	let elsewhere = $derived(shown.filter((lecture) => ![...buildings.values()].flat().some((visit) => visit.lecture === lecture)));
	let marked = $derived(
		new Map([...buildings].map(([code, courses]): [string, Marked] => [
			code,
			{ hues: courses.map(({ lecture }) => planner.hueOf(lecture)), preview: courses.every(({ lecture }) => lecture === extra) }
		]))
	);

	/** The course and buildings that stand out while something is pointed at. */
	let focus = $derived(pointed ?? preview);
	let focused = $derived(
		tagged ? [tagged.code] : focus ? [...buildings].filter(([, courses]) => courses.some((visit) => sameLecture(visit.lecture, focus))).map(([code]) => code) : []
	);

	// Room for the courses that are not on the map. A course that is only pointed at must not resize it.
	let reserved = $state(0);
	$effect(() => {
		if (!extra) reserved = elsewhereHeight;
	});
	let frame = $derived<Frame>({
		campus: whole,
		width,
		height,
		side: mobile ? 10 : 14,
		top,
		bottom: bottom + (mobile ? Math.max(36, reserved) + 8 : Math.max(55, reserved) + 11),
		spare: elsewhereHeight ? 0 : mobile ? 40 : 62
	});
	let view = $derived.by(() => {
		if (!camera) return wholeCampus(frame);
		const held = holdCampus(camera, frame);
		const box = !tagged && focused.length ? buildingBoxes.get(focused[0]) : undefined;
		return box && !following ? reveal(held, box, frame) : held;
	});

	let zoomBottom = $derived(bottom + (mobile ? 48 : 0));
	let zoomButtons = $derived<Box>([width - (mobile ? 50 : 54), height - zoomBottom - 80, width, height - zoomBottom]);

	/** What a building is called next to its title, "E3-1" or "26동". */
	const nameOf = (code: string) => school.buildingName?.(code, settings.locale) ?? code;
	/** Its name in full, unless that is all of the above. */
	const title = (code: string) => {
		const name = campus.names[code]?.[settings.locale === 'ko' ? 0 : 1] ?? '';
		return name === nameOf(code) ? '' : name;
	};

	const measure = (() => {
		let context: CanvasRenderingContext2D | null | undefined;
		return (text: string, weight: number) => {
			context ??= document.createElement('canvas').getContext('2d');
			if (!context) return text.length * 10;
			context.font = `${weight} 14px ${getComputedStyle(root!).fontFamily}`;
			return Math.ceil(context.measureText(text).width - text.length * 0.42);
		};
	})();

	interface Tag {
		code: string;
		courses: Visit<Lecture>[];
		/** The courses it has a dot for: all, or the one it names. */
		dots: Visit<Lecture>[];
		text: string;
		room: string;
		/** The list of courses is open in its place. */
		card: boolean;
		box: Box;
	}

	let tags = $derived.by((): Tag[] => {
		if (!root || !width) return [];
		const named = hovered && !buildings.has(hovered) ? [hovered] : [];
		const rank = (code: string) => [Number(code === opened), Number(!tagged && focused.includes(code)), buildings.get(code)?.length ?? 0];
		const items = [...buildings.keys(), ...named]
			.map((code) => ({ code, rank: rank(code), building: toFrame(view, buildingBoxes.get(code)!) }))
			.filter(({ building: [left, up, right, down] }) =>
				right >= 8 && left <= width - 8 && down >= top - 10 && up <= height - frame.bottom + 20)
			.sort((a, b) => b.rank[0] - a.rank[0] || b.rank[1] - a.rank[1] || b.rank[2] - a.rank[2])
			.map(({ code, building }) => {
				const courses = buildings.get(code) ?? [];
				const card = !mobile && code === opened && courses.length > 0;
				const listed = !tagged && focus ? courses.find(({ lecture }) => sameLecture(lecture, focus)) : undefined;
				const single = listed ?? (courses.length === 1 ? courses[0] : undefined);
				const text = single ? single.lecture.title : courses.length ? fill(l.COURSE_COUNT, { n: courses.length }) : title(code);
				const room = single && focused.includes(code) ? single.room : '';
				const dots = single ? [single] : courses;
				const least = 26 + measure(nameOf(code), 700) + (dots.length ? dots.length * 12 + 4 : 0) + (text ? 7 + measure(text, 550) : 0);
				return {
					code, courses, dots, text, room, card, building,
					width: card ? CARD_WIDTH : Math.min(width - 24, 260, least),
					height: card ? Math.min(54 + 50 * courses.length, height - top - bottom) : 34,
					large: card
				};
			});
		const boxes = placeTags(items, items.map(({ building }) => building), frame, [zoomButtons]);
		return items.map(({ code, courses, dots, text, room, card }, i) => ({ code, courses, dots, text, room, card, box: boxes[i] }));
	});

	let landmarks = $derived(
		campus.landmarks.map(({ name: [ko, en], ...rest }) => {
			const text = settings.locale === 'ko' ? ko : en;
			return { ...rest, code: '', text, width: measureLabel(text), height: 16 };
		})
	);
	let labels = $derived(
		spreadLabels(
			[...landmarks, ...codeLabels(campus.buildings).map((label) => {
				const text = nameOf(label.code);
				return { ...label, text, width: label.width + measureLabel(text) - measureLabel(label.code), kind: 'code', turn: 0 };
			})],
			({ code, kind }) => kind !== 'road' && !(kind === 'code' && code.includes('-'))
		)
	);

	function measureLabel(text: string) {
		return [...text].reduce((sum, letter) => sum + (letter > '\u00ff' ? 11.5 : 6.6), 6);
	}

	function labelShown({ code, kind, x, y, width: w, zoom }: (typeof labels)[number]) {
		if (view.zoom < zoom - 0.001 || (kind === 'code' && (buildings.has(code) || code === hovered))) return false;
		const [left, middle] = [x * view.zoom + view.x, y * view.zoom + view.y];
		const box: Box = [left - w / 2, middle - 8, left + w / 2, middle + 8];
		return middle > top - 10 && box[0] > 4 && box[2] < width - 4 && ![zoomButtons, ...tags.map((tag) => tag.box)].some((other) => overlapArea(box, other) > 0);
	}

	function zoomBy(factor: number) {
		const at = centreOf(frame);
		// The first step in goes to where the courses are.
		const visited = [...visits(lectures, school, campus).keys()].map((code) => buildingBoxes.get(code)!);
		const target: Point = camera || !visited.length
			? mapPoint(view, at)
			: [0, 1].map((axis) => (Math.min(...visited.map((box) => box[axis])) + Math.max(...visited.map((box) => box[axis + 2]))) / 2) as Point;
		camera = zoomTo(view.zoom * factor, target, at, frame);
	}

	const pointers = new Map<number, Point>();
	/** Where the fingers and the map were when the last finger came or went. */
	let grip: { view: Camera; points: Point[] } | undefined;
	let dragged = false;

	function position(event: MouseEvent): Point {
		const { left, top: y } = root!.getBoundingClientRect();
		return [event.clientX - left, event.clientY - y];
	}

	function takeGrip() {
		grip = { view, points: [...pointers.values()] };
	}

	function press(event: PointerEvent) {
		if (event.button || pointers.size === 2) return;
		if (!pointers.size) dragged = false;
		pointers.set(event.pointerId, position(event));
		takeGrip();
	}

	function drag(event: PointerEvent & { currentTarget: HTMLElement }) {
		if (!grip || !pointers.has(event.pointerId)) return;
		pointers.set(event.pointerId, position(event));
		const [from, other] = grip.points;
		const [to, toOther] = pointers.values();
		if (!dragged) {
			if (!toOther && (!camera || Math.hypot(to[0] - from[0], to[1] - from[1]) < 5)) return;
			// Only now: a captured press would never click the building under it.
			event.currentTarget.setPointerCapture(event.pointerId);
			dragged = following = true;
			hovered = null;
		}
		if (toOther) {
			const spread = (a: Point, b: Point) => Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
			const middle = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
			const zoom = (grip.view.zoom * spread(to, toOther)) / spread(from, other);
			camera = zoomTo(zoom, mapPoint(grip.view, middle(from, other)), middle(to, toOther), frame);
		} else if (camera) {
			camera = holdCampus({ ...grip.view, x: grip.view.x + to[0] - from[0], y: grip.view.y + to[1] - from[1] }, frame);
		}
	}

	function release(event: PointerEvent) {
		if (!pointers.delete(event.pointerId)) return;
		if (pointers.size) takeGrip();
		else following = false;
	}

	let settling: ReturnType<typeof setTimeout> | undefined;

	function wheel(event: WheelEvent) {
		const step = event.deltaY * (event.deltaMode ? 16 : 1);
		if (!step || (event.target as Element).closest('[role=dialog]')) return;
		// The page scrolls first: down past the whole campus, and back up again. A scroll that has begun goes on.
		if (!event.cancelable || (!camera && (step > 0 || (window.scrollY > 0 && !event.ctrlKey)))) return;
		event.preventDefault();
		const at = position(event);
		// A trackpad sends many small steps, which the map can follow as they are.
		following = Math.abs(step) < 40;
		camera = zoomTo(view.zoom * Math.exp(-step * (event.ctrlKey ? 0.01 : 0.002)), mapPoint(view, at), at, frame);
		clearTimeout(settling);
		settling = setTimeout(() => (following = false), 160);
	}

	const buildingAt = (event: Event) => (event.target as Element).closest('[data-code]')?.getAttribute('data-code') ?? null;

	function click(event: MouseEvent) {
		if (dragged) return;
		const code = buildingAt(event);
		if (code && buildings.has(code)) toggle(code);
		else {
			opened = null;
			hovered = code;
		}
	}

	async function toggle(code: string) {
		tagged = null;
		if (mobile) {
			// After this click, or it would count as one outside the sheet and close it.
			setTimeout(() => (opened = code));
			return;
		}
		opened = opened === code ? null : code;
		if (!opened) return;
		await tick();
		root?.querySelector<HTMLElement>('[role=dialog]')?.focus({ preventScroll: true });
	}

	async function close() {
		const code = opened;
		opened = tagged = null;
		await tick();
		if (document.activeElement === document.body) root?.querySelector<HTMLElement>(`[data-tag="${code}"]`)?.focus({ preventScroll: true });
	}

	const ARROWS: Record<string, Point> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

	function keydown(event: KeyboardEvent) {
		const arrow = ARROWS[event.key];
		if (event.key === 'Escape' && opened && !mobile) close();
		else if (arrow && camera) camera = holdCampus({ ...view, x: view.x + arrow[0] * 80, y: view.y + arrow[1] * 80 }, frame);
		else return;
		event.preventDefault();
	}

	/** Lights up a course's building, or a building, while the pointer or the focus is on this. */
	const pointing = (code: string, lecture?: Lecture) => {
		const on = () => (tagged = { code, lecture });
		const off = () => (tagged = null);
		return { onmouseenter: on, onmouseleave: off, onfocus: on, onblur: off };
	};

	const dot = (lecture: Lecture) => courseStyle(planner.hueOf(lecture));
	const about = (code: string, courses: Visit<Lecture>[]) => `${[nameOf(code), title(code)].filter(Boolean).join(' ')}: ${courses.map(({ lecture }) => lecture.title).join(', ')}`;
</script>

{#snippet halos(kind: 'light' | 'sand' | 'dust')}
	{#each [...marked] as [code, { hues }] (code)}
		{@const [left, up, right, down] = buildingBoxes.get(code)!}
		<span
			class={['halo', kind]}
			aria-hidden="true"
			style="--x:{left};--y:{up};--across:{right - left};--down:{down - up};{haloStyle(code, hues)}"
			style:opacity={focused.length ? (focused.includes(code) ? 1 : 0.55) : 0.8}
			transition:fade={{ duration: 320 }}
		><i></i></span>
	{/each}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="map" class:mobile class:arrived role="group" aria-label={l.CAMPUS_MAP} bind:this={root} bind:clientWidth={width} bind:clientHeight={height} onkeydown={keydown} onwheel={wheel}>
	{#if width}
		<!-- The tags are the buttons for what a click here does. -->
		<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
		<div
			class="view"
			class:zoomed={camera}
			class:following
			style:--top="{top}px"
			onpointerdown={press}
			onpointermove={drag}
			onpointerup={release}
			onpointercancel={release}
			onpointerover={(event) => event.pointerType !== 'touch' && !following && (hovered = buildingAt(event))}
			onpointerleave={(event) => event.pointerType !== 'touch' && (hovered = null)}
			onclick={click}
			onanimationend={() => (arrived = true)}
		>
			<div
				class="campus"
				style="--campus-zoom:{view.zoom};transform:translate({view.x}px,{view.y}px)"
				style:width="calc(var(--campus-zoom) * {campus.width}px)"
				style:height="calc(var(--campus-zoom) * {campus.height}px)"
			>
				<Ground {campus} />
				{@render halos('light')}
				{@render halos('sand')}
				<Buildings width={campus.width} height={campus.height} {shapes} {marked} />
				{@render halos('dust')}
				{#each labels as label (label.kind + label.text)}
					<span
						class={['label', label.kind]}
						class:shown={labelShown(label)}
						aria-hidden="true"
						style="--x:{label.x};--y:{label.y};--turn:{label.turn ?? 0}deg">{label.text}</span>
				{/each}
			</div>
			<span class="paper-grain" aria-hidden="true"></span>
		</div>
		<span class="fade" class:shown={camera} aria-hidden="true"></span>

		{#each tags as { code, courses, dots, text, room, card, box } (code)}
			{#if card}
				<div
					class="glass card"
					class:following
					role="dialog"
					tabindex="-1"
					aria-label={about(code, courses)}
					style="transform:translate({box[0]}px,{box[1]}px);max-height:{box[3] - box[1]}px"
				>
					<p><b>{nameOf(code)}</b> {title(code)}</p>
					{#each courses as { lecture, room: where } (lecture)}
						<button type="button" class="course" style={dot(lecture)} {...pointing(code, lecture)} onclick={(event) => ondetails(lecture, event.currentTarget)}>
							<i></i>
							<span>
								<strong>{lecture.title}</strong>
								<span>{[meetingSummary(l, lecture), where].filter(Boolean).join(' · ')}</span>
							</span>
						</button>
					{/each}
				</div>
			{:else}
				<button
					type="button"
					class="glass course tag"
					class:following
					class:preview={marked.get(code)?.preview}
					data-tag={code}
					disabled={!courses.length}
					aria-label={courses.length ? about(code, courses) : undefined}
					aria-haspopup="dialog"
					style="{courses.length ? dot(courses[0].lecture) + ';' : ''}transform:translate({box[0]}px,{box[1]}px)"
					{...pointing(code)}
					onclick={() => toggle(code)}
				>
					<b>{nameOf(code)}</b>
					{#if dots.length}
						<span class="dots">{#each dots as { lecture } (lecture)}<i class="course" style={dot(lecture)}></i>{/each}</span>
					{/if}
					{#if text}<span class="text" class:quiet={!courses.length}>{text}</span>{/if}
					{#if room}<span class="quiet">{room}</span>{/if}
				</button>
			{/if}
		{/each}

		<div class="glass zoom" style:bottom="{zoomBottom}px">
			<button type="button" class="icon-button" aria-label={l.ZOOM_IN} onclick={() => zoomBy(1.35)}><Icon icon="add" size={20} /></button>
			<button type="button" class="icon-button" aria-label={l.ZOOM_OUT} aria-disabled={!camera} onclick={() => camera && zoomBy(1 / 1.35)}>
				<Icon icon="remove" size={20} />
			</button>
		</div>

		{#if campus.attribution}
			<a class="source" href={campus.attribution.href} target="_blank" rel="noopener noreferrer" style:bottom="{bottom - 14}px">{campus.attribution.text}</a>
		{/if}

		{#if elsewhere.length}
			<div class="elsewhere" style:bottom="{bottom}px" bind:clientHeight={elsewhereHeight}>
				<h3 class:sr-only={mobile}>{l.OFF_MAP}</h3>
				<ul>
					{#each elsewhere as lecture (lecture)}
						<li class:dimmed={focus && !sameLecture(focus, lecture)}>
							<CourseChip
								title={lecture.title}
								hue={planner.hueOf(lecture)}
								preview={lecture === extra}
								onclick={(event) => ondetails(lecture, event.currentTarget)}
							/>
							{shortPlace(lecture.where, school) || l.NO_PLACE}
						</li>
					{/each}
				</ul>
			</div>
		{/if}
	{/if}
</div>

{#if mobile && opened && buildings.has(opened)}
	<BuildingSheet
		code={nameOf(opened)}
		name={title(opened)}
		courses={buildings.get(opened)!}
		anchor={root?.querySelector<HTMLElement>(`[data-tag="${opened}"]`) ?? undefined}
		onclose={() => (opened = null)}
		{ondetails}
	/>
{/if}

<style>
	/* Registered, so that everything measured with it moves together while it changes. */
	@property --campus-zoom {
		syntax: '<number>';
		inherits: true;
		initial-value: 0.3;
	}

	.map {
		position: absolute;
		inset: 0;
		overflow: hidden;
		letter-spacing: -0.03em;
	}

	.view {
		position: absolute;
		inset: 0;
		overflow: hidden;
		background: var(--map-ground);
		touch-action: none;
		user-select: none;
		animation: fade-in 480ms ease-out;

		&.zoomed {
			cursor: grab;
		}

		&.zoomed.following {
			cursor: grabbing;
		}
	}

	/* What lies on the campus comes after it. */
	.map:not(.arrived) > :is(.tag, .card, .zoom, .elsewhere, .source) {
		animation: fade-in 240ms 200ms ease-out backwards;
	}

	/* The card's header lies over the map, on its own light. */
	.map:not(.mobile) > .view {
		mask: linear-gradient(transparent calc(var(--top) - 74px), #000 calc(var(--top) + 4px));
	}

	/* Where the page itself has to scroll, a finger on the map must be able to do it. */
	@media (max-height: 560px) {
		.view:not(.zoomed) {
			touch-action: pan-y;
		}
	}

	.campus {
		position: absolute;
		inset: 0 auto auto 0;
		transform-origin: 0 0;
		transition: transform var(--move), --campus-zoom var(--move);

		.following > & {
			transition: none;
		}

		> :global(svg) {
			position: absolute;
			inset: 0;
			display: block;
			width: 100%;
			height: 100%;
			overflow: visible;
		}
	}

	/* Each building has its own small layer: one for the whole map would be too large to blur on a phone. */
	.halo {
		--pad: 160px;
		position: absolute;
		left: calc(var(--campus-zoom) * var(--x) * 1px - var(--pad));
		top: calc(var(--campus-zoom) * var(--y) * 1px - var(--pad));
		width: calc(var(--campus-zoom) * var(--across) * 1px + 2 * var(--pad));
		height: calc(var(--campus-zoom) * var(--down) * 1px + 2 * var(--pad));
		pointer-events: none;
		transition: opacity 480ms ease-out;

		> i {
			position: absolute;
			inset: calc(var(--pad) - 24px);
			border-radius: 14px;
			background: var(--sand);
			transform: var(--spread);
			filter: blur(24px) saturate(1.6);
			opacity: var(--map-sand-opacity);
		}
	}

	.halo.light > i {
		inset: calc(var(--pad) - 10px);
		background: var(--light);
		transform: none;
		filter: blur(26px) saturate(1.4);
		opacity: var(--map-light-opacity);
	}

	.halo.sand,
	.halo.dust {
		mask: var(--texture-sand) 0 0 / 320px, var(--texture-sand) 137px 91px / 320px, var(--texture-flow) 0 0 / 700px;
		mask-composite: add, intersect;
	}

	.halo.dust > i {
		inset: var(--pad);
		background: var(--dust);
		filter: blur(5px) saturate(1.3);
		opacity: var(--map-dust-opacity);
	}

	.paper-grain {
		position: absolute;
		inset: 0;
		pointer-events: none;
		background: var(--texture-grain) 0 0 / 128px;
		mix-blend-mode: soft-light;
		opacity: var(--map-grain-opacity);
	}

	.label {
		position: absolute;
		left: calc(var(--campus-zoom) * var(--x) * 1px);
		top: calc(var(--campus-zoom) * var(--y) * 1px);
		transform: translate(-50%, -50%) rotate(var(--turn));
		pointer-events: none;
		font-size: 12px;
		font-weight: 550;
		letter-spacing: -0.02em;
		line-height: 1.35;
		white-space: nowrap;
		color: light-dark(oklch(0.453 calc(0.035 * var(--neutral)) calc(var(--hue) + 6 * var(--lean))), oklch(0.831 calc(0.023 * var(--neutral)) calc(var(--hue) + 7 * var(--lean))));
		opacity: 0;
		transition: opacity var(--fade);

		&.shown {
			opacity: 1;
		}

		&.code {
			font-size: 11px;
			font-weight: 600;
			letter-spacing: -0.03em;
		}

		&.hill {
			color: light-dark(#2f6650, #93c4ad);
		}

		&.water {
			color: light-dark(#2c4f92, #a9c6ff);
		}

		&.gate {
			font-weight: 650;
			color: var(--ink-soft);
		}
	}

	/* Zoomed in, the map runs under what is at the bottom. */
	.fade {
		position: absolute;
		inset: auto 0 0;
		height: 150px;
		pointer-events: none;
		background: linear-gradient(to top, var(--map-ground) 34%, transparent);
		opacity: 0;
		transition: opacity var(--fade);

		&.shown {
			opacity: 1;
		}

		.mobile > & {
			height: 200px;
			background: linear-gradient(to top, var(--map-ground) 62%, transparent);
		}
	}

	.tag,
	.card {
		position: absolute;
		inset: 0 auto auto 0;
		transition: transform var(--move);
		animation: fade-in 200ms ease-out;

		&.following {
			transition: none;
		}
	}

	.tag {
		display: flex;
		align-items: center;
		gap: 7px;
		box-sizing: border-box;
		max-width: min(260px, calc(100% - 24px));
		height: 34px;
		padding: 0 13px 0 11px;
		border: 0;
		border-radius: 17px;
		box-shadow: inset 0 0 0 1px var(--glass-rim), 0 0 0 1px var(--line);
		font-size: 14px;
		font-weight: 550;
		letter-spacing: -0.03em;
		white-space: nowrap;
		cursor: pointer;

		&:has(.text + .quiet) {
			max-width: min(330px, calc(100% - 24px));
		}

		&:disabled {
			pointer-events: none;
		}

		&.preview {
			outline: 1.5px dashed var(--course-line);
			outline-offset: -1.5px;
		}

		b {
			font-weight: 700;
		}
	}

	.text {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.quiet {
		font-weight: 450;
		color: var(--text-muted);
	}

	.dots {
		display: flex;
		gap: 3px;

		i {
			flex: none;
			width: 9px;
			height: 9px;
		}
	}

	.dots i,
	.card i {
		border-radius: 50%;
		background: light-dark(oklch(0.74 calc(0.13 * var(--w)) var(--h)), oklch(0.72 calc(0.13 * var(--w)) var(--h)));
	}

	.card {
		z-index: 1;
		box-sizing: border-box;
		width: 268px;
		padding: 13px 6px 6px;
		overflow: auto;
		outline: 0;

		p {
			height: 28px;
			box-sizing: border-box;
			margin: 0;
			padding: 0 10px;
			overflow: hidden;
			font-size: 14px;
			line-height: 21px;
			text-overflow: ellipsis;
			white-space: nowrap;
			color: var(--text-muted);
		}

		b {
			margin-right: 3px;
			font-size: 17px;
			font-weight: 700;
			color: var(--text);
		}

		button {
			display: flex;
			align-items: center;
			gap: 10px;
			width: 100%;
			height: 50px;
			padding: 0 10px;
			border: 0;
			border-radius: 16px;
			background: transparent;
			color: inherit;
			text-align: start;
			letter-spacing: inherit;
			line-height: 1.25;
			cursor: pointer;
			transition: background-color var(--fade);

			&:hover {
				background: var(--fill-strong);
			}

			> i {
				flex: none;
				width: 10px;
				height: 10px;
			}

			> span {
				display: grid;
				gap: 1px;
				min-width: 0;

				> * {
					overflow: hidden;
					text-overflow: ellipsis;
					white-space: nowrap;
				}

				> span {
					font-size: 13px;
					font-weight: 450;
					color: var(--text-muted);
					font-variant-numeric: tabular-nums;
				}
			}
		}

		strong {
			font-size: 15px;
			font-weight: 600;
		}
	}

	.zoom {
		position: absolute;
		right: 14px;
		display: grid;
		border-radius: 20px;
		overflow: hidden;
		box-shadow: inset 0 0 0 1px var(--glass-rim), 0 0 0 1px var(--line);

		.mobile > & {
			right: 10px;
		}

		button {
			display: grid;
			place-items: center;
			width: 40px;
			height: 40px;
			padding: 0;

			&[aria-disabled='true'] {
				color: var(--icon-muted);
				cursor: default;
			}
		}
	}

	/* In the margin below the courses and the buttons. */
	.source {
		position: absolute;
		right: 16px;
		font-size: 10.5px;
		line-height: 14px;
		letter-spacing: -0.01em;
		color: var(--text-muted);
		text-decoration: none;

		&:hover {
			text-decoration: underline;
		}
	}

	.elsewhere {
		position: absolute;
		inset-inline: 16px 66px;

		.mobile > & {
			inset-inline: 0;
		}
	}

	h3 {
		margin: 0 0 7px 4px;
		font-size: 13px;
		font-weight: 600;
		line-height: 16px;
		letter-spacing: inherit;
		color: var(--text-muted);
	}

	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
		margin: 0;
		padding: 0;
		list-style: none;

		.mobile & {
			flex-wrap: nowrap;
			padding: 0 14px;
			overflow-x: auto;
			scrollbar-width: none;
		}
	}

	li {
		flex: none;
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
		color: var(--text-muted);
		transition: opacity var(--fade);
	}

	.dimmed {
		opacity: 0.55;
	}
</style>

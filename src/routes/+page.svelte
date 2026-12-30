<script lang="ts">
	import { Icon } from 'nunui';
	import AppHeader from '#lib/components/AppHeader.svelte';
	import SearchField from '#lib/components/SearchField.svelte';
	import { matchesSchool } from '#lib/core/schoolSearch.ts';
	import { forward } from '#lib/core/start.ts';
	import { getSettings } from '#lib/settings.svelte.ts';
	import { fill } from '#lib/string/fill.ts';
	import { SCHOOLS } from '#schools';
	import { lightStyle } from '#schools/colours.ts';
	import Light from './Light.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let query = $state('');
	let cards = $derived(data.cards.map((card) => ({
		...card,
		school: data.schools.find(({ id }) => id === card.id)!
	})));
	let results = $derived(cards.filter(({ school }) => matchesSchool(school, query)));
	let list: HTMLUListElement;

	function searchKey(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'Escape') {
			query = '';
		} else if (event.key === 'ArrowDown' && results.length) {
			event.preventDefault();
			list.querySelector('a')?.focus();
		} else if (event.key === 'Enter' && results.length === 1) {
			event.preventDefault();
			list.querySelector('a')?.click();
		}
	}

	/** A link that is pasted over this address does not load the page anew if only its hash differs. */
	function readAddress() {
		const to = location.hash && forward(location, () => ({}), SCHOOLS);
		if (to) location.replace(to);
	}

	const count = (n: number) => n.toLocaleString(settings.locale);
</script>

<svelte:head>
	<title>{l.CHOOSE_SCHOOL} · TTL</title>
	<meta name="description" content={l.SCHOOLS_INTRO} />
</svelte:head>

<svelte:window onhashchange={readAddress} />

<!-- Of no university, so there is little colour around their cards. -->
<Light colours={{ main: '#6a6c7c', light: { hue: 275, tint: 0.4, hue2: 275, tint2: 0.4, neutral: 0.7 } }} />

<div class="page">
	<AppHeader page="schools" />
	<main>
		<h2>{l.CHOOSE_SCHOOL}</h2>
		<p>{l.SCHOOLS_INTRO}</p>
		<search>
			<SearchField label={l.SEARCH_SCHOOLS} placeholder={l.SEARCH_SCHOOL_HINT} bind:value={query}
				aria-controls="school-list" aria-keyshortcuts="ArrowDown Enter Escape" onkeydown={searchKey} />
		</search>
		<div role="status" class:sr-only={results.length > 0} class:empty={!results.length}>
			{#if !results.length}{l.NO_SCHOOLS}
			{:else if query.trim()}{fill(l.SCHOOL_COUNT, { n: results.length })}{/if}
		</div>
		<ul id="school-list" bind:this={list}>
			{#each results as { id, school, courses, semesters, campus } (id)}
				<li>
					<a class="tinted" href="/{id}" style={lightStyle(school.colours)} data-sveltekit-preload-data="tap" data-sveltekit-preload-code="hover">
						<span class="light" aria-hidden="true"><span class="silk"></span><span class="silk-stipple"></span></span>
						<svg class="campus" viewBox="0 0 {campus.width} {campus.height}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
							{#each campus.buildings as [walls, shaded, roofs]}
								<path class="wall" d={walls} /><path class="shaded" d={shaded} /><path class="roof" d={roofs} />
							{/each}
						</svg>
						<span class="emblem"><img src={school.logo} alt="" width="56" height="56" /></span>
						<span class="arrow" aria-hidden="true"><Icon icon="arrow_forward" size={21} /></span>
						<strong>{school.name[settings.locale]}</strong>
						<span class="facts"><span>{fill(l.COURSE_COUNT, { n: count(courses) })}</span> <span>{fill(l.SEMESTER_COUNT, { n: semesters })}</span></span>
					</a>
				</li>
			{/each}
		</ul>
	</main>
</div>

<style>
	.page {
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		align-items: center;
		min-height: 100dvh;
		padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
	}

	main {
		box-sizing: border-box;
		flex: 1;
		width: 100%;
		padding: 18px 12px 20px;
	}

	h2 {
		margin: 0 8px 8px;
		font-size: 27px;
		font-weight: 600;
		letter-spacing: -0.035em;
	}

	p {
		margin: 0 8px 22px;
		font-size: 15px;
		line-height: 1.55;
		color: var(--text-soft);
		word-break: keep-all;
		text-wrap: pretty;
	}

	search {
		display: flex;
		margin: 0 0 18px;
		background: var(--card);
		border-radius: 25px;
	}

	.empty {
		padding: 48px 12px;
		text-align: center;
		color: var(--text-muted);
	}

	ul {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 10px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	a.tinted {
		position: relative;
		isolation: isolate;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		height: 100%;
		padding: 16px 15px;
		overflow: hidden;
		border-radius: 24px;
		background: light-dark(oklch(0.962 calc(0.017 * var(--tint)) var(--hue)), var(--card-solid));
		color: var(--ink);
		text-decoration: none;

		/* The rim lies over everything, like that of a course. */
		&::after {
			content: '';
			position: absolute;
			inset: 0;
			border-radius: inherit;
			box-shadow: inset 0 0 0 1px var(--card-rim);
			pointer-events: none;
		}

		> :global(*) {
			flex: none;
		}
	}

	.light {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
		transition: transform 600ms cubic-bezier(0.2, 0.8, 0.2, 1);
		transform-origin: 100% 0;
	}

	.light .silk-stipple {
		opacity: 0.45;
	}

	.campus {
		position: absolute;
		inset: 0;
		z-index: -1;
		width: 100%;
		height: 100%;
		pointer-events: none;
		mask-image: linear-gradient(55deg, transparent 12%, #000 68%);
		opacity: 0.57;
		transition: transform 600ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity var(--fade);
	}

	.wall {
		fill: light-dark(oklch(0.84 calc(0.055 * var(--tint)) var(--hue)), oklch(0.34 calc(0.045 * var(--tint)) var(--hue)));
	}

	.shaded {
		fill: light-dark(oklch(0.78 calc(0.06 * var(--tint)) var(--hue)), oklch(0.28 calc(0.04 * var(--tint)) var(--hue)));
	}

	.roof {
		fill: light-dark(oklch(0.99 calc(0.008 * var(--tint)) var(--hue)), oklch(0.48 calc(0.05 * var(--tint)) var(--hue)));
	}

	.emblem {
		display: grid;
		place-items: center;
		width: fit-content;
		padding: 5px;
		margin-bottom: 10px;
		background: #fff;
		border-radius: 15px;
		box-shadow: 0 2px 8px #11172a0b;
	}

	img {
		width: 42px;
		height: 42px;
		object-fit: contain;
	}

	.arrow {
		position: absolute;
		top: 16px;
		right: 16px;
		color: var(--ink-soft);
		transition: transform var(--move), color var(--fade);
	}

	strong {
		overflow-wrap: anywhere;
		margin-top: 7px;
		font-size: 15px;
		font-weight: 600;
		line-height: 1.3;
		letter-spacing: -0.02em;
	}

	.facts {
		display: flex;
		flex-wrap: wrap;
		column-gap: 8px;
		margin-top: 2px;
		font-size: 13px;
		color: var(--ink-soft);
		font-variant-numeric: tabular-nums;
	}

	@media (hover: hover) {
		a.tinted:hover {
			.light {
				transform: scale(1.18);
			}

			.campus {
				opacity: 0.78;
				transform: scale(1.04);
			}

			.arrow {
				color: var(--ink);
				transform: translateX(3px);
			}
		}
	}

	@media (min-width: 720px) {
		main {
			max-width: var(--page-width);
			padding: 26px 32px 24px;
		}

		h2 {
			margin-inline: 0;
			margin-bottom: 8px;
			font-size: 34px;
		}

		ul {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 16px;
		}

		a.tinted {
			padding: 20px 24px;
			border-radius: 28px;
		}

		p { margin: 0 0 20px; font-size: 16px; }
		search { margin-bottom: 24px; }
		img { width: 56px; height: 56px; }
		.arrow { top: 20px; right: 22px; }
		.emblem { margin-bottom: 14px; border-radius: 17px; }

		strong {
			margin-top: 8px;
			font-size: 17px;
		}

		.facts {
			font-size: 14px;
		}
	}

	@media (min-width: 1100px) {
		ul {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
</style>

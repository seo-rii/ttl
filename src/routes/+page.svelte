<script lang="ts">
	import AppHeader from '#lib/components/AppHeader.svelte';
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
	/** On wide screens. The last row is not to have a single card. */
	let columns = $derived(data.cards.length === 4 || data.cards.length % 3 === 1 || data.cards.length > 9 || data.cards.length === 8 ? 4 : 3);
	let sources = $derived(new Map(data.cards.flatMap(({ source }) => (source ? [[source.href, source] as const] : []))));

	/** A link that is pasted over this address does not load the page anew if only its hash differs. */
	function readAddress() {
		const to = location.hash && forward(location, () => ({}), SCHOOLS);
		if (to) location.replace(to);
	}

	const count = (n: number) => n.toLocaleString(settings.locale);
</script>

<svelte:head>
	<title>{l.CHOOSE_SCHOOL} · TTL</title>
</svelte:head>

<svelte:window onhashchange={readAddress} />

<!-- Of no university, so there is little colour around their cards. -->
<Light colours={{ main: '#6a6c7c', light: { hue: 275, tint: 0.4, hue2: 275, tint2: 0.4, neutral: 0.7 } }} />

<div class="page">
	<AppHeader page="schools" />
	<main>
		<h2>{l.CHOOSE_SCHOOL}</h2>
		<ul style:--columns={columns}>
			{#each data.cards as { id, courses, semesters, campus } (id)}
				{@const school = data.schools.find((entry) => entry.id === id)!}
				<li>
					<a class="tinted" href="/{id}" style={lightStyle(school.colours)} data-sveltekit-preload-data="tap" data-sveltekit-preload-code="hover">
						<span class="light" aria-hidden="true"><span class="silk"></span><span class="silk-stipple"></span></span>
						<svg viewBox="0 0 {campus.width} {campus.height}" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
							{#each campus.buildings as [walls, shaded, roofs]}
								<path class="wall" d={walls} /><path class="wall shaded" d={shaded} /><path class="roof" d={roofs} />
							{/each}
						</svg>
						<span class="grain" aria-hidden="true"></span>
						<span class="wordmark" aria-hidden="true"><span>{school.logo}</span><span>TTL</span></span>
						<strong>{school.name[settings.locale]}</strong>
						<span class="facts"><span>{fill(l.COURSE_COUNT, { n: count(courses) })}</span> <span>{fill(l.SEMESTER_COUNT, { n: semesters })}</span></span>
					</a>
				</li>
			{/each}
		</ul>
	</main>
	{#if sources.size}
		<footer>{#each sources.values() as { href, text } (href)}<a {href} target="_blank" rel="noopener noreferrer">{text}</a>{/each}</footer>
	{/if}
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
		margin: 0 8px 18px;
		font-size: 27px;
		font-weight: 600;
		letter-spacing: -0.035em;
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
		height: 214px;
		padding: 13px 15px;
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

	.light,
	svg,
	.grain {
		position: absolute;
		inset: 0;
		z-index: -1;
		pointer-events: none;
	}

	.light {
		transition: transform 700ms cubic-bezier(0.2, 0.8, 0.2, 1);
		transform-origin: 100% 0;
	}

	svg {
		/* A little lower than the card, as it moves up when it is pointed at. */
		inset: 38% 0 auto;
		width: 100%;
		height: calc(62% + 6px);
		mask-image: linear-gradient(transparent 4%, #000 62%);
		opacity: 0.8;
		transition: transform 700ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity var(--fade);
	}

	.wall {
		fill: light-dark(oklch(0.89 calc(0.045 * var(--tint)) var(--hue)), oklch(0.33 calc(0.045 * var(--tint)) var(--hue)));
	}

	.shaded {
		fill: light-dark(oklch(0.85 calc(0.055 * var(--tint)) var(--hue)), oklch(0.29 calc(0.04 * var(--tint)) var(--hue)));
	}

	.roof {
		fill: light-dark(oklch(0.985 calc(0.008 * var(--tint)) var(--hue)), oklch(0.42 calc(0.05 * var(--tint)) var(--hue)));
	}

	.wordmark {
		font-size: 25px;
		font-weight: 350;
		line-height: 1.2;
		letter-spacing: -0.04em;
		white-space: nowrap;

		span {
			padding-right: 0.08em;
			margin-right: -0.08em;
			background: var(--logo-ttl);
			background-clip: text;
			color: transparent;
		}

		span:first-child {
			font-size: 0.7em;
			background-image: var(--logo-kaist);
		}
	}

	strong {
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

			svg {
				opacity: 1;
				transform: translateY(-5px);
			}
		}
	}

	footer {
		display: flex;
		gap: 12px;
		padding: 0 20px 18px;
		font-size: 12px;

		a {
			color: var(--text-muted);
			text-decoration: none;

			&:hover {
				text-decoration: underline;
				text-underline-offset: 3px;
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
			margin-bottom: 22px;
			font-size: 34px;
		}

		ul {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 16px;
		}

		a.tinted {
			height: clamp(244px, 33dvh, 340px);
			padding: 20px 24px;
			border-radius: 28px;
		}

		.wordmark {
			font-size: 33px;
		}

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
			grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		}
	}
</style>

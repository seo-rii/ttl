<script lang="ts">
	import { untrack } from 'svelte';
	import { courseStyle } from '#lib/core/palette.ts';
	import Meter from './Meter.svelte';
	import { standing, type Planner } from './planner.svelte.ts';

	let { planner, hideMet, onselect }: {
		planner: Planner;
		/** Leave out requirements that need nothing more. */
		hideMet: boolean;
		onselect: (id: string) => void;
	} = $props();

	let { t, progress } = $derived(planner);
	let rows = $derived(planner.rows.filter((row) => !hideMet || standing(row, planner).state !== 'done'));

	// How much each requirement just gained. Loading a plan or changing its settings is no gain.
	let gains = $state<Record<string, { amount: number; count: number }>>({});
	let before: { plan: string; earned: Map<string, number> } | undefined;
	$effect(() => {
		const plan = planner.storage + JSON.stringify(planner.profile);
		const earned = new Map(planner.rows.map((row) => [row.id, row.earned]));
		untrack(() => {
			if (before?.plan === plan) {
				for (const [id, now] of earned) {
					const amount = now - (before.earned.get(id) ?? now);
					if (amount > 0) gains[id] = { amount, count: (gains[id]?.count ?? 0) + 1 };
					else if (amount < 0) delete gains[id];
				}
			} else gains = {};
		});
		before = { plan, earned };
	});
</script>

<ul class="cards">
	{#each rows as row (row.id)}
		{@const { text, state } = standing(row, planner)}
		{@const gain = gains[row.id]}
		{@const goal = row.target === null ? '–' : planner.amount(row.target, row.unit)}
		{@const note = row.review?.[0] ?? row.asides?.[0]}
		<li>
			<button type="button" class="course card" class:checking={state === 'check'} class:unknown={row.unknown} style={courseStyle(planner.hue(row.id))}
				aria-pressed={planner.filter === row.id} onclick={() => onselect(row.id)}>
				<span class="name">{row.label}</span>
				<span class="standing" class:done={state === 'done'}>{text}</span>
				<span class="value">
					<b>{row.earned}</b> <span class="goal">{#if row.unknown}{planner.amount(row.earned, row.unit).slice(String(row.earned).length)}{:else}/ {goal}{/if}</span>
					{#if gain}
						{#key gain.count}<span class="gain" aria-hidden="true">+{planner.amount(gain.amount, row.unit)}</span>{/key}
					{/if}
				</span>
				{#if !row.unknown}<Meter value={row.target ? row.earned / row.target : 0} done={state === 'done'} />{/if}
				<span class="lines">
					{#if row.needs.length}
						<span class="needs">{t('남은 과목', 'Still to take')}: {row.needs.map((need) => planner.needTitle(need)).join(', ')}</span>
					{/if}
					{#if row.used.length || row.needs.length}
						<span class="used" class:more={!row.needs.length}>
							{t('들은 과목', 'Taken')}: {row.used.map((course) => planner.title(course)).join(', ') || t('없음', 'none')}
						</span>
					{/if}
					{#if row.asides && note}<span class="hint">{note}</span>{/if}
				</span>
			</button>
		</li>
	{:else}
		<li class="empty">{progress.complete ? t('남은 요건 없음', 'No requirements left') : progress.sentence}</li>
	{/each}
</ul>

<style>
	.cards {
		list-style: none;
		margin: 0;
		padding: 0;
		overflow: hidden;
		border-radius: 22px;
		background: var(--card-solid);
	}

	.card {
		position: relative;
		box-sizing: border-box;
		display: grid;
		grid-template: 'name value' auto 'meter meter' auto 'lines lines' auto / minmax(0, 1fr) auto;
		align-items: baseline;
		gap: 7px 10px;
		width: 100%;
		padding: 13px 16px 14px;
		border: 0;
		background: transparent;
		color: var(--text);
		letter-spacing: -0.02em;
		text-align: left;
		cursor: pointer;
		transition: box-shadow var(--fade), background-color var(--fade), transform var(--move-fast);

		&:focus-visible {
			outline-offset: -3px;
		}

		> :global(.meter) {
			grid-area: meter;
		}
	}

	li + li .card::before {
		content: '';
		position: absolute;
		top: 0;
		left: 16px;
		right: 0;
		height: 1px;
		background: var(--separator);
	}

	.name {
		grid-area: name;
		font-size: 16px;
		font-weight: 650;
	}

	.standing {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		font-size: 13.5px;
		font-weight: 500;
		color: var(--text-muted);
		white-space: nowrap;

		&.done {
			color: var(--primary);
		}
	}

	/* Phones show this in words only when the numbers do not say it. */
	.checking .standing {
		grid-area: lines;
		position: static;
		width: auto;
		height: auto;
		clip-path: none;
	}

	.checking .lines {
		display: none;
	}

	.value {
		grid-area: value;
		font-size: 14px;
		font-weight: 500;
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;

		b {
			font-size: 17px;
			font-weight: 700;
			color: var(--text);
		}
	}

	.gain {
		display: none;
	}

	.lines {
		grid-area: lines;
		font-size: 13.5px;
		font-weight: 450;
		color: var(--text-muted);

		> span {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			display: block;
		}

		.needs + .used {
			display: none;
		}

		.hint {
			font-size: 12.5px;
			color: var(--icon-muted);
		}
	}

	/* Nobody knows how far this is, so there is no bar, and that is said in words. */
	.unknown {
		grid-template-rows: auto auto;
		grid-template-areas: 'name value' 'lines lines';

		.lines,
		&.checking .lines {
			display: block;
			grid-area: lines;
		}

		&.checking .standing {
			grid-area: value;
			font-size: 14px;
		}

		.value {
			display: none;
		}
	}

	.empty {
		padding: 40px 16px;
		font-size: 15px;
		text-align: center;
		color: var(--text-muted);
	}

	@media (min-width: 1100px) {
		.cards {
			box-sizing: border-box;
			display: grid;
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-auto-rows: 1fr;
			gap: 10px;
			height: 100%;
			border-radius: 0;
			background: none;
			overflow: visible;
		}

		li:last-child:nth-child(odd) {
			grid-column: 1 / -1;
		}

		li + li .card::before {
			display: none;
		}

		.card {
			grid-template: 'name standing' auto 'value value' auto 'meter meter' auto 'lines lines' 1fr / minmax(0, 1fr) auto;
			row-gap: 8px;
			height: 100%;
			padding: 14px 18px 13px;
			border-radius: 22px;
			background: var(--card);
			box-shadow: inset 0 0 0 1px var(--card-rim);

			&:hover {
				background: var(--card-solid);
			}

			&:active {
				transform: scale(0.985);
			}

			&[aria-pressed='true'] {
				background: var(--card-solid);
				box-shadow: inset 0 0 0 2px var(--primary);
			}

			&:focus-visible {
				outline-offset: 2px;
			}
		}

		.name {
			font-size: 15.5px;
		}

		.standing,
		.checking .standing {
			grid-area: standing;
			position: static;
			width: auto;
			height: auto;
			clip-path: none;
		}

		.checking .lines {
			display: grid;
		}

		.value {
			font-size: 14.5px;
			line-height: 1;

			b {
				font-size: 27px;
				font-weight: 750;
				letter-spacing: -0.04em;
			}
		}

		.goal {
			margin-left: 2px;
		}

		.gain {
			display: inline-block;
			margin-left: 9px;
			font-weight: 700;
			color: var(--primary);
			opacity: 0;
			animation: gain 1.3s ease-out;
		}

		.lines {
			align-self: start;
			display: grid;
			gap: 3px;
			padding-top: 2px;
			font-size: 13px;
			font-weight: 500;
			line-height: 1.38;

			.needs + .used {
				display: block;
			}

			.needs,
			.more {
				display: -webkit-box;
				-webkit-box-orient: vertical;
				-webkit-line-clamp: 2;
				line-clamp: 2;
				white-space: normal;
				word-break: keep-all;
				overflow-wrap: anywhere;
			}

			.needs {
				color: var(--text);
			}
		}
	}

	@media (min-width: 1720px) {
		.cards {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			height: auto;

			/* With the notes, three rows fill a high window. Fewer would get too high themselves. */
			&:has(> li:nth-child(7)) {
				flex: 1 0 auto;
			}
		}

		.lines .more {
			-webkit-line-clamp: 3;
			line-clamp: 3;
		}

		li:last-child {
			&:nth-child(n) {
				grid-column: auto;
			}

			&:nth-child(3n + 1) {
				grid-column: 1 / -1;
			}

			&:nth-child(3n + 2) {
				grid-column: 2 / -1;
			}
		}
	}

	@keyframes gain {
		0% {
			opacity: 0;
			transform: translateY(8px);
		}

		18%,
		62% {
			opacity: 1;
			transform: none;
		}

		100% {
			opacity: 0;
			transform: translateY(-8px);
		}
	}
</style>

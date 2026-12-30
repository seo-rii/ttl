<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { CircularProgress } from 'nunui';
	import type { Drawing } from '#lib/components/timetable/capture.svelte.ts';
	import QrCard from '#lib/components/timetable/QrCard.svelte';
	import { renderImage } from '#lib/components/timetable/render.ts';
	import { qrCode } from '#lib/components/timetable/share.ts';
	import { courseStyle } from '#lib/core/palette.ts';
	import type { Course } from '#lib/graduation/model.ts';
	import { getSettings } from '#lib/settings.svelte.ts';
	import Cap from './Cap.svelte';
	import Light from './Light.svelte';
	import Meter from './Meter.svelte';
	import Wave from './Wave.svelte';
	import { standing, type Planner } from './planner.svelte.ts';

	let { planner, name, qr, ondraw, onfail }: Drawing & { planner: Planner } = $props();

	const settings = getSettings();
	let l = $derived(settings.messages);
	let { t, report, progress } = $derived(planner);
	/** Whole terms in three columns, one after another. The browser's own columns do not survive the copy into the image. */
	let columns = $derived.by(() => {
		const terms = [...new Set(planner.courses.map((course) => course.semester))].sort()
			.map((term) => ({ term, courses: planner.courses.filter((course) => course.semester === term) }));
		const height = (courses: Course[]) => courses.length + 2;
		const total = terms.reduce((sum, { courses }) => sum + height(courses), 0);
		const columns: (typeof terms)[] = [[], [], []];
		let above = 0;
		for (const term of terms) {
			columns[Math.floor(((above + height(term.courses) / 2) / total) * 3)].push(term);
			above += height(term.courses);
		}
		return columns;
	});
	let code = $state('');
	let poster: HTMLDivElement;

	// Mounted for one image.
	onMount(() => {
		draw().then(ondraw, onfail);
	});

	async function draw() {
		if (qr) code = qrCode(await planner.link());
		await tick();
		return renderImage(poster);
	}
</script>

{#snippet light()}<div class="light"><Light complete={progress.complete} /></div>{/snippet}

<div class="poster" aria-hidden="true" inert bind:this={poster}>
	{@render light()}
	<header>
		<div>
			<p class="profile">{#each planner.counter.about as part}<span>{part}</span>{/each}</p>
			<h2>{name ? name + l.OF + ' ' : ''}{t('졸업 계획', name ? 'graduation plan' : 'Graduation plan')}</h2>
			<p class="figures">
				{#if report.totalTarget === null}<span><b>{report.total}</b>{t('학점', ' credits')}</span>{:else}
				<span>{t(report.totalTarget + '학점 중 ', '')}<b>{report.total}</b>{t('학점', ' of ' + report.totalTarget + ' credits')}</span>{/if}
				<span>{t('요건 ' + planner.rows.length + '개 중 ', '')}<b>{progress.met}</b>{t('개', ' of ' + planner.rows.length + ' requirements')}</span>
			</p>
			<p class="left">{progress.sentence}{#if progress.complete}<Cap still />{/if}</p>
		</div>
		<!-- Larger than on a timetable, as a whole plan makes a denser code. -->
		{#if code}<QrCard {code} size={156} {light} />{/if}
	</header>
	<div class="progress"><Wave still value={progress.value} label="" /></div>
	<ul class="requirements">
		{#each planner.rows as row (row.id)}
			{@const { text, state } = standing(row, planner)}
			<li class="course" style={courseStyle(planner.hue(row.id))}>
				<span class="name">{row.label}</span>
				{#if row.unknown}<span class="space"></span>{:else}<Meter still value={row.target ? row.earned / row.target : 0} done={state === 'done'} />{/if}
				<span class="standing" class:done={state === 'done'}>{text}</span>
				<span class="value"><b>{row.earned}</b>{row.target === null ? planner.amount(row.earned, row.unit).slice(String(row.earned).length) : ' / ' + planner.amount(row.target, row.unit)}</span>
			</li>
		{/each}
	</ul>
	{#if planner.courses.length}
		<div class="columns">
			{#each columns as terms}
				<div>
					{#each terms as { term, courses } (term)}
						<h3>{planner.shortTerm(term)} <span>{planner.brief(courses)}</span></h3>
						<ul>
							{#each courses as course (planner.key(course))}
								{@const category = planner.category(course)}
								<li class="course" class:other={category === 'other'} style={courseStyle(planner.hue(category))}>{planner.title(course)}</li>
							{/each}
						</ul>
					{/each}
				</div>
			{/each}
		</div>
	{/if}
	<footer>
		{#if progress.caveat}<span>{progress.caveat}</span>{/if}
		<span class="school">{planner.school.name[settings.locale]}</span>
	</footer>
</div>
<div class="cover" role="status">
	<CircularProgress indeterminate aria-hidden="true" />
	<p>{l.CAPTURING}</p>
</div>

<style>
	/* The look of the timetable's image, but as long as the plan. */
	.poster {
		position: fixed;
		left: 0;
		top: 0;
		z-index: 1000000000;
		box-sizing: border-box;
		width: 540px;
		padding: 26px 24px 18px;
		overflow: clip;
		background: var(--card-solid);
		color: var(--text);
		font-size: 13px;
		line-height: 1.35;
		font-variant-numeric: tabular-nums;
		/* The same letter widths at every scale, so lines break in the image as they do here. */
		text-rendering: geometricPrecision;
	}

	/* With a ground of its own: the mask makes it a group, and the grain blends with nothing outside. */
	.light {
		position: absolute;
		inset: 0 0 auto;
		height: 340px;
		background: var(--card-solid);
		mask-image: linear-gradient(#000 40%, transparent);
	}

	header {
		position: relative;
		display: flex;
		justify-content: space-between;
		gap: 18px;
		color: var(--ink);

		> div {
			min-width: 0;
			display: flex;
			flex-direction: column;
		}
	}

	p,
	h2,
	h3,
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.profile,
	.figures {
		display: flex;
		flex-wrap: wrap;
		gap: 0 12px;
	}

	.profile {
		font-size: 15px;
		font-weight: 600;
	}

	/* A long name moves the rest to a second line. */
	h2 {
		max-height: 2.4em;
		margin: 4px 0 6px;
		overflow: hidden;
		font-size: 30px;
		font-weight: 750;
		line-height: 1.2;
		letter-spacing: -0.045em;
		word-break: keep-all;
		overflow-wrap: anywhere;
	}

	.figures {
		font-size: 14px;
		font-weight: 550;
		color: var(--ink-soft);

		b {
			font-weight: 750;
			color: var(--ink);
		}
	}

	.left {
		margin-top: auto;
		padding-top: 10px;
		font-size: 20px;
		font-weight: 700;
		letter-spacing: -0.035em;
	}

	.progress {
		position: relative;
		padding: 8px 0 14px;
	}

	.requirements {
		position: relative;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 15px 24px;

		li {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			align-items: baseline;
			gap: 5px 8px;

			> :global(.meter),
			> .space {
				grid-column: 1 / -1;
			}

			/* As high as the bar that is not there. */
			> .space {
				height: 6px;
			}
		}
	}

	.name {
		grid-column: 1 / -1;
		overflow: hidden;
		font-size: 14px;
		font-weight: 650;
		letter-spacing: -0.02em;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.standing {
		font-weight: 500;
		color: var(--text-muted);

		&.done {
			color: var(--primary);
		}
	}

	.value {
		color: var(--text-muted);

		b {
			font-weight: 700;
			color: var(--text);
		}
	}

	.columns {
		position: relative;
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 18px;
		margin-top: 18px;
		padding-top: 14px;
		border-top: 1px solid var(--separator);

		h3 {
			font-size: 13px;
			font-weight: 650;
			letter-spacing: -0.02em;
			white-space: nowrap;

			span {
				margin-left: 3px;
				font-size: 12px;
				font-weight: 500;
				color: var(--text-muted);
			}
		}

		ul {
			padding: 2px 0 11px;
		}

		li {
			position: relative;
			overflow: hidden;
			padding-left: 10px;
			font-size: 12px;
			line-height: 17px;
			letter-spacing: -0.02em;
			white-space: nowrap;
			text-overflow: ellipsis;
			color: var(--text-soft);

			/* The colour of the requirement it counts towards. */
			&::before {
				content: '';
				position: absolute;
				left: 0;
				top: 6px;
				width: 5px;
				height: 5px;
				border-radius: 50%;
				background: var(--course-line);
			}

			&.other::before {
				background: var(--icon-muted);
			}
		}
	}

	footer {
		position: relative;
		display: flex;
		align-items: baseline;
		gap: 16px;
		padding-top: 10px;
		font-size: 12px;
		font-weight: 500;
		letter-spacing: -0.02em;
		color: var(--text-muted);
		word-break: keep-all;

		.school {
			margin-left: auto;
			font-size: 15px;
			font-weight: 350;
			letter-spacing: -0.03em;
			text-align: right;
			text-wrap: balance;
		}
	}

	.cover {
		position: fixed;
		inset: 0;
		z-index: 1000000001;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 14px;
		background: var(--card-solid);
		color: var(--text-soft);
	}
</style>

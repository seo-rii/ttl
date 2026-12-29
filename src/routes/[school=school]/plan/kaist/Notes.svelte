<script lang="ts">
	import { Icon } from 'nunui';
	import { common, departments, minorPrograms, type Profile } from '#lib/graduation/model.ts';
	import type { Report } from '#lib/graduation/simulator.ts';
	import type { Planner } from '../planner.svelte.ts';

	/** What the calculation cannot decide, and where to look it up. */
	let { planner }: { planner: Planner<Profile, Report> } = $props();

	let { t, report, profile } = $derived(planner);
	let additionalSource = $derived.by(() => {
		if (profile.path === 'double' || (profile.path === 'minor' && !profile.minorProgram)) {
			return departments[profile.secondary].requirements.url;
		}
		const special = { ai: '72059391740150187', semiconductor: '72059391740150577' };
		const id = profile.minorProgram ? minorPrograms[profile.minorProgram].id
			: profile.path === 'ai' || profile.path === 'semiconductor' ? special[profile.path] : null;
		return id && 'https://pdfviewer.kaist.ac.kr/streamdocs/view/sd;streamdocsId=' + id;
	});
	let sources = $derived([
		[common.catalogs[2026].url, t('공통요건', 'General rules')],
		[report.source, t('주전공 이수요건', 'Major requirements')],
		...(additionalSource ? [[additionalSource, t('추가전공 이수요건', 'Program requirements')]] : []),
		[common.sources.bulletin, t('연도별 요람', 'All bulletins')]
	]);
</script>

<div class="notes">
	{#if report.review.length}
		<ul class="review">
			{#each report.review as note}<li><Icon icon="info" size={18} /><span>{note}</span></li>{/each}
		</ul>
	{/if}
	{#if report.baseTarget !== report.totalTarget}
		<p>{t('체육 4AU 대신 졸업 기준 ' + report.baseTarget + '학점 → ' + report.totalTarget + '학점',
			'Replacing 4 PE AUs raises the target from ' + report.baseTarget + ' to ' + report.totalTarget + ' credits')}</p>
		{#if report.convertedCredits}<p>{t('이미 들은 체육 2AU는 2학점으로 반영', '2 PE AUs count as 2 credits')}</p>{/if}
	{/if}
	{#if report.unassigned.length}
		<h3>{t('총학점에만 반영한 과목', 'Only in the total')}<span>{planner.credits(report.unassigned.map((course) => ({ ...course, au: 0 })))}</span></h3>
		<ul class="courses">
			{#each report.unassigned as course}
				<li><span>{planner.title(course)}</span><span>{course.code}</span><span>{planner.credits([course])}</span></li>
			{/each}
		</ul>
	{/if}
	<h3>{t('별도 확인', 'Check separately')}</h3>
	<ul class="checks">{#each report.checks as check}<li>{check}</li>{/each}</ul>
	<p>{t('담은 과목을 모두 통과한 것으로 계산. 실제 졸업사정은 학과와 학사시스템에서 확인',
		'Assumes every course in the plan was passed. Verify official results with your department')}</p>
	<div class="links">
		{#each sources as [url, label]}
			<a href={url} target="_blank" rel="noopener noreferrer" aria-label={label + t(' (새 탭에서 열림)', ' (opens in a new tab)')}>
				{label}<Icon icon="open_in_new" size={15} />
			</a>
		{/each}
	</div>
</div>

<style>
	.notes {
		font-size: 14px;
		font-weight: 450;
		line-height: 1.5;
		letter-spacing: -0.015em;
		color: var(--text-soft);
		word-break: keep-all;
		overflow-wrap: anywhere;
	}

	h3 {
		display: flex;
		align-items: baseline;
		gap: 7px;
		margin: 14px 0 4px;
		font-size: 15.5px;
		font-weight: 650;
		letter-spacing: -0.03em;
		color: var(--text);

		span {
			font-size: 14px;
			font-weight: 500;
			color: var(--text-muted);
		}
	}

	p {
		margin: 10px 0 0;
		color: var(--text-muted);
	}

	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.review {
		display: grid;
		gap: 6px;
		font-weight: 500;
		color: var(--text);

		li {
			display: flex;
			gap: 7px;
		}

		:global(.notranslate) {
			flex: none;
			margin-top: 1px;
			color: var(--primary);
		}
	}

	.courses li {
		display: flex;
		gap: 10px;
		padding: 3px 0;
		font-variant-numeric: tabular-nums;

		> :first-child {
			flex: 1;
			color: var(--text);
		}

		> :last-child {
			white-space: nowrap;
		}
	}

	.checks {
		display: grid;
		gap: 3px;

		li {
			position: relative;
			padding-left: 13px;

			&::before {
				content: '';
				position: absolute;
				left: 2px;
				top: 0.66em;
				width: 4px;
				height: 4px;
				border-radius: 50%;
				background: var(--icon-muted);
			}
		}
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 0 4px;
		margin: 8px -8px 0;
	}

	a {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 36px;
		padding: 0 8px;
		border-radius: 12px;
		font-weight: 600;
		text-decoration: none;
		color: var(--primary);

		&:hover {
			background: var(--fill);
		}
	}
</style>

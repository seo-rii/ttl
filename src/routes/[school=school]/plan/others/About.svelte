<script lang="ts">
	import { Checkbox } from 'nunui';
	import { CHECKED } from '#lib/graduation/index.ts';
	import type { SchoolProfile, SchoolReport, SchoolRequirement } from '#lib/graduation/school/evaluate.ts';
	import type { Planner } from '../planner.svelte.ts';
	import Source from './Source.svelte';

	/** More about a requirement: what is good to know, a tick for what was checked, and where all of it is written. */
	let { planner, row }: { planner: Planner<SchoolProfile, SchoolReport>; row: SchoolRequirement } = $props();

	let { t } = $derived(planner);
	/** Each page once. */
	let sources = $derived([...new Map(row.sources.map((cited) => [cited.source + '/' + cited.page, cited])).values()]);
</script>

<div class="about">
	{#if row.byHand}<p>{t('인정 과목 목록 없음, 아래에서 담은 과목을 여기에 반영', 'No list of courses. What is added below counts here')}</p>{/if}
	{#if row.within}<p>{t('다른 요건과 중복 계산', 'Its courses count elsewhere too')}</p>{/if}
	{#each row.asides as aside}<p>{aside}</p>{/each}
	{#if row.review.length && !row.unknown}
		<div class="settle">
			<Checkbox checked={row.settled} label={t('위 내용 확인함', 'Checked')}
				onchange={(event) => planner.tick(CHECKED + row.id, event.currentTarget.checked)} />
		</div>
	{/if}
	<ul>
		{#each sources as cited}
			<li><span>{t('기준', 'Source')}</span> <Source {planner} {cited} /></li>
		{/each}
	</ul>
</div>

<style>
	.about {
		font-size: 13px;
		font-weight: 450;
		color: var(--text-muted);
	}

	p {
		margin: 4px 0 0;
	}

	.settle {
		margin-top: 6px;
		font-size: 14px;
		color: var(--text);
	}

	ul {
		margin: 8px 0 0;
		padding: 0;
		list-style: none;
		font-size: 12.5px;
	}
</style>

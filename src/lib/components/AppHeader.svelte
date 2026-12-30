<script lang="ts">
	import { Icon, IconButton } from 'nunui';
	import SchoolMenu from './SchoolMenu.svelte';
	import { getSchool } from '../school.ts';
	import { getSettings } from '../settings.svelte.ts';
	import { fill } from '../string/fill.ts';

	interface Props {
		/** Which page this is. Those of a university link to its other one, and lead to the other universities. */
		page: 'schools' | 'timetable' | 'planner';
		/** When the catalog was crawled, if the university does not say when all of them were collected. Shown on wide screens. */
		version?: number;
	}

	let { page, version }: Props = $props();

	// svelte-ignore state_referenced_locally
	const school = page === 'schools' ? null : getSchool();
	const settings = getSettings();
	let l = $derived(settings.messages);
	let other = $derived(
		page === 'planner'
			? { href: `/${school?.id}`, label: l.TABLE, icon: 'calendar_view_week' }
			: { href: `/${school?.id}/plan`, label: l.GRADUATION, icon: 'school' }
	);

	// Same output on the server and in the browser, whatever their own locale and time zone.
	function format(time: number, options: Intl.DateTimeFormatOptions) {
		return new Intl.DateTimeFormat(settings.locale === 'ko' ? 'ko-KR' : 'en-US', {
			...options,
			timeZone: 'Asia/Seoul'
		}).format(time);
	}
</script>

<header>
	<div class="brand" class:university={school}>
		<h1 class:menu={school}>
			{#if school}
				<SchoolMenu planner={page === 'planner'} />
			{:else}
				<span class="ttl">TTL</span>
			{/if}
		</h1>
		<p>
			{#if version !== undefined && school?.collected}
				<time datetime={school.collected} title={format(Date.parse(school.collected), { dateStyle: 'full' })}>
					{fill(l.AS_OF, { time: format(Date.parse(school.collected), { month: 'long', day: 'numeric' }) })}
				</time>
			{:else if version !== undefined}
				{@const time = format(version, { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
				<time datetime={new Date(version).toISOString()} title={format(version, { dateStyle: 'full', timeStyle: 'short' })}>
					{fill(l.AS_OF, { time })}
				</time>
			{/if}
			<span>by <a href="https://seorii.page">@seo-rii</a></span>
		</p>
	</div>
	<div class="actions">
		{#if school?.graduation}
			<a class="press" href={other.href}>
				<Icon icon={other.icon} size={22} outlined />
				<span>{other.label}</span>
			</a>
		{/if}
		<IconButton
			size={44}
			icon="dark_mode"
			outlined={!settings.dark}
			aria-label={l.DARK_MODE}
			aria-pressed={settings.dark}
			onclick={() => settings.toggleDark()}
		/>
		<IconButton
			size={44}
			icon="translate"
			aria-label={l.SWITCH_LANGUAGE}
			lang={settings.locale === 'ko' ? 'en' : 'ko'}
			onclick={() => settings.setLocale(settings.locale === 'ko' ? 'en' : 'ko')}
		/>
	</div>
</header>

<style>
	/* On phones the header lies on the page's silk, on wide screens on the plain page. */
	header {
		position: relative;
		z-index: 1;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex: none;
		width: 100%;
		min-height: 56px;
		padding: 0 6px 0 20px;
		color: var(--ink);
	}

	h1 {
		margin: 0;
		line-height: 1.2;
		white-space: nowrap;

		:global(.ttl) {
			font-size: 26.4px;
			font-weight: 350;
			letter-spacing: -0.04em;
			/* Room for the last letter, which the negative letter spacing would cut off. */
			padding-right: 0.08em;
			margin-right: -0.08em;
			background: var(--logo-ttl);
			background-clip: text;
			color: transparent;
		}
	}

	.menu {
		display: flex;
		min-width: 0;
		/* Align TTL with the start of the page, inside the button's padding. */
		margin-left: -10px;
		font-size: clamp(18px, 2vw, 22px);
		font-weight: 650;
		letter-spacing: -0.03em;

		:global(.trigger) {
			min-width: 0;
		}

		:global(.arrow) {
			color: var(--ink-soft);
		}

		@media (max-width: 499.98px) {
			+ p {
				display: none;
			}
		}
	}

	.brand {
		display: flex;
		align-items: baseline;
		gap: 9px;
		min-width: 0;
		white-space: nowrap;

		&.university {
			align-items: center;
			gap: 4px;
		}
	}

	p {
		margin: 0;
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-soft);

		a {
			color: inherit;
			text-decoration: none;

			&:hover {
				color: var(--text);
				text-decoration: underline;
				text-underline-offset: 3px;
			}
		}

		/* No room beside the buttons on phones. */
		time {
			display: none;
		}

		time + span::before {
			content: '·';
			display: none;
			margin-inline: 2px 6px;
		}
	}

	.actions {
		display: flex;
		flex: none;
		align-items: center;

		> a {
			display: grid;
			place-items: center;
			min-width: 44px;
			height: 44px;
			border-radius: 22px;
			text-decoration: none;
		}

		> a > span:not(:global(.notranslate)) {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}

		:global(button) {
			--icon-button-scale: 0.5;
			--ripple-color: currentColor;
			--opacity: 0.09;
			color: inherit;
			line-height: 0;
		}
	}

	@media (min-width: 1100px) {
		header {
			max-width: var(--page-width);
			min-height: 68px;
			padding: 6px 32px 0;
			color: var(--text);
		}

		.brand {
			gap: 12px;
		}

		p {
			color: var(--text-muted);

			time,
			time + span::before {
				display: inline-block;
			}
		}

		.actions > a {
			padding: 0 14px;
			border-radius: 14px;
			font-size: 15px;
			font-weight: 600;

			&:hover {
				background: var(--fill);
			}

			:global(.notranslate) {
				display: none;
			}

			> span:not(:global(.notranslate)) {
				position: static;
				width: auto;
				height: auto;
				clip-path: none;
			}
		}
	}
</style>

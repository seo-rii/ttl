<script lang="ts">
	import { page } from '$app/state';
	import { browser } from '$app/env';

	const page_title = 'TTL';
	const __GA = import.meta.env.VITE_GA;

	if (browser) window._GA_ = __GA;
	let path = '';

	$effect(() => {
		const pathname = page.url.pathname;
		if (!window.gtag || path === pathname) return;
		path = pathname;
		window.gtag('config', __GA, { page_title, page_path: pathname });
	});
</script>

<svelte:head>
	<script async src="https://www.googletagmanager.com/gtag/js?id={__GA}"></script>
	<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js', new Date());gtag('config',window._GA_);function gads(){setTimeout(()=>{try{(window.adsbygoogle||[]).push({})}catch(e){}},500)}</script>
</svelte:head>

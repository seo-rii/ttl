/**
 * A browser for the course lists that a script cannot ask for, as their pages put the requests together themselves.
 * Only what a crawler has not kept yet needs it.
 */
import { execFileSync } from 'node:child_process';
import https from 'node:https';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { buffer } from 'node:stream/consumers';
import tls from 'node:tls';
import { failure, Refusal, retry } from './retry.ts';

/** How long a page may take for an answer, in milliseconds. */
export const PATIENCE = 180_000;

/** Playwright from the project or from where npm keeps global packages, as it is too large to come with the site for this. */
export function playwright() {
	const require = createRequire(import.meta.url);
	for (const folder of [() => '', () => execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim()]) {
		try {
			return require(join(folder(), 'playwright'));
		} catch {
			// The next one, if any.
		}
	}
	throw new Error('This course list opens in a browser only. Get one with\n  npm install -g playwright && npx playwright install chromium\n'
		+ 'which leaves this project as it is, and run this again.');
}

/** The certificates that Node.js trusts, which its types do not know of yet. */
const trusted = () => (tls as unknown as { getCACertificates(): string[] }).getCACertificates();

interface Answer { status: number; headers: Record<string, string>; body: Buffer }

const send = (url: string, method: string, headers: Record<string, string>, body: Buffer | null, agent: https.Agent) => new Promise<Answer>((resolve, reject) => {
	https.request(url, { method, headers, agent, signal: AbortSignal.timeout(PATIENCE) }, (response) => {
		const kept = Object.entries(response.headers).filter(([name]) => !/^(transfer-encoding|connection|content-length)$/.test(name))
			.map(([name, value]) => [name, Array.isArray(value) ? value.join('\n') : value!]);
		buffer(response).then((body) => resolve({ status: response.statusCode!, headers: Object.fromEntries(kept), body }), reject);
	}).on('error', reject).end(body ?? undefined);
});

/**
 * Opens a browser for the pages of a domain, "sogang.ac.kr". What it asks for is sent from here, so that failures are known as
 * such, and a certificate that a server leaves out can be added to the trusted ones, as PEM. Other domains are not asked.
 */
export async function openBrowser(domain: string, certificate?: string) {
	const agent = (maxSockets: number) => new https.Agent({
		keepAlive: true, maxSockets, proxyEnv: process.env, ...(certificate && { ca: [...trusted(), certificate] })
	} as https.AgentOptions);
	const browser = await playwright().chromium.launch();
	const files = agent(3), known = new Map<string, Answer>();

	/** Runs a task with a new page. Only what fails on the way to the server is worth another try, with another page. */
	const visit = <T>(name: string, task: (page: any) => Promise<T>) => retry(name, async () => {
		const page = await browser.newPage({ locale: 'ko-KR', viewport: { width: 1600, height: 1200 } });
		// Some servers know a visitor by the connection.
		const session = agent(1);
		let fail: (error: unknown) => void;
		const failed = new Promise<never>((_, reject) => { fail = reject; });
		await page.route('**/*', async (route: any) => {
			const request = route.request(), url: string = request.url(), { protocol, hostname } = new URL(url);
			if (protocol !== 'https:' || !`.${hostname}`.endsWith(`.${domain}`)) return route.abort();
			const file = request.method() === 'GET' && !['document', 'xhr', 'fetch'].includes(request.resourceType());
			try {
				let answer = known.get(url);
				if (!answer) {
					const { host, ...all } = await request.allHeaders() as Record<string, string>, body: Buffer | null = request.postDataBuffer();
					const headers = Object.fromEntries(Object.entries(all).filter(([name]) => !name.startsWith(':')));
					answer = await send(url, request.method(), { ...headers, 'accept-encoding': 'identity', ...(body && { 'content-length': String(body.length) }) }, body, file ? files : session);
					if (answer.status >= 400 && !(file && answer.status === 404)) throw failure(answer.status);
					if (file) known.set(url, answer);
				}
				await route.fulfill(answer);
			} catch (error) {
				fail(error);
				await route.abort().catch(() => {});
			}
		});
		try {
			return await Promise.race([failed, task(page).catch((error) => { throw new Refusal(error.message, { cause: error }); })]);
		} finally {
			await page.close();
			session.destroy();
		}
	});
	const close = async () => {
		files.destroy();
		await browser.close();
	};
	return { visit, close };
}

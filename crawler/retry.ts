/** Waits before each new try, in milliseconds. They add up to about a minute. */
const WAITS = [2_000, 4_000, 8_000, 16_000, 32_000];

/** A failure that asking again does not change, so `retry` throws it at once. */
export class Refusal extends Error {}

/** `fetch` only says "fetch failed" and keeps what happened in the cause. */
export function reason(error: unknown) {
	const { message, cause } = error as Error & { cause?: { code?: string; message?: string } };
	const detail = cause?.code ?? cause?.message;
	return detail ? `${message} (${detail})` : message;
}

/** Runs a task until it succeeds, waiting longer after each failure. The last failure is thrown. */
export async function retry<T>(name: string, task: () => Promise<T>, waits = WAITS): Promise<T> {
	for (const [i, wait] of waits.entries()) {
		try {
			return await task();
		} catch (error) {
			if (error instanceof Refusal) throw error;
			console.warn(`${name}: ${reason(error)}, trying again in ${wait / 1000} s (${i + 1}/${waits.length})`);
		}
		await new Promise((resolve) => setTimeout(resolve, wait));
	}
	return task();
}

/** The failure of an answer that is not a good one: 500 and more pass, and anything else, such as 403 and 429, is not to be asked again. */
export const failure = (status: number) => new (status < 500 ? Refusal : Error)(`HTTP ${status}`);

/** `fetch` for the course lists of the universities. It tries again when the connection breaks or the server is out of order. */
export async function request(name: string, url: string | URL, init?: RequestInit, waits = WAITS): Promise<Response> {
	try {
		return await retry(name, async () => {
			const response = await fetch(url, init);
			if (!response.ok) throw failure(response.status);
			// The connection can break in the middle of the answer too, so it is read here.
			return new Response(await response.arrayBuffer(), response);
		}, waits);
	} catch (error) {
		throw new Error(`${name}: ${reason(error)}`, { cause: error });
	}
}

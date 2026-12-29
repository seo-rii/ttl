/** Waits before each new try, in milliseconds. They add up to about a minute. */
const WAITS = [2_000, 4_000, 8_000, 16_000, 32_000];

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
			console.warn(`${name}: ${reason(error)}, trying again in ${wait / 1000} s (${i + 1}/${waits.length})`);
		}
		await new Promise((resolve) => setTimeout(resolve, wait));
	}
	return task();
}

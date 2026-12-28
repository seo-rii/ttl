/** Puts values into a message, e.g. `fill('{n}명', { n: 12 })`. */
export function fill(message: string, values: Record<string, string | number>): string {
	return message.replace(/\{(\w+)\}/g, (placeholder, key) => String(values[key] ?? placeholder));
}

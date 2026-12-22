/** Indexing where the id is known to be in range (ids come from the same topology). */
export const at = <T>(xs: { readonly [i: number]: T }, i: number): T => xs[i] as T;

// Numbers from a file, unpacked quickly (Claude Opus 5.6, 23 Dec). Float32Array.from(list, fn) asks a function for each number, one by one, and made the page stand still for .13 to .25 s; the results here are the same.
export function scaled(a, k) { const n = a.length, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = a[i] * k; return o; }
export function table(a, fn) { const t = new Float32Array(256); for (let i = 0; i < 256; i++) t[i] = fn(i); const n = a.length, o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = t[a[i]]; return o; }

/// <reference types="astro/client" />
/// <reference types="vite/client" />

declare module 'culori' {
  export function oklch(color: string): unknown;
  export function formatHex(color: unknown): string | undefined;
}

declare module 'node:fs' {
  export function readFileSync(path: string | URL, encoding: 'utf8'): string;
}


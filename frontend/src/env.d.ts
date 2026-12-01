/// <reference types="astro/client" />

declare module 'culori' {
  export function oklch(color: string): unknown;
  export function formatHex(color: unknown): string | undefined;
}

// Subpath-safe asset resolver: works identically at root (localhost / Render)
// and under a GitHub Pages subpath (/wise2-block-warz/).

export const ASSET_BASE =
  typeof location !== 'undefined' && typeof import.meta?.url === 'string'
    ? new URL('..', import.meta.url).pathname.replace(/\/$/, '')
    : '';

export function resolveAsset(p) {
  if (!p || typeof p !== 'string') return p;
  if (p.startsWith('/')) return ASSET_BASE + p;
  return p;
}

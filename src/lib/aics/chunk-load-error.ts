export function isChunkLoadError(error: Error | null) {
  return Boolean(error && (
    error.name === 'ChunkLoadError' ||
    /loading chunk|failed to load chunk|failed to fetch dynamically imported module|importing a module script failed/i.test(error.message)
  ))
}

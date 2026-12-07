/**
 * Return only the 16×16 terrain-detail chunks affected by wood quantity changes.
 * Resource keys use the renderer's stable "x:y" tile format.
 */
export function getChangedTerrainDetailChunkKeys(
  previous: ReadonlyMap<string, number>,
  next: ReadonlyMap<string, number>,
  chunkSize = 16
): string[] {
  if (!Number.isInteger(chunkSize) || chunkSize < 1) {
    throw new RangeError("Terrain detail chunk size must be a positive integer.");
  }

  const changed = new Set<string>();
  const markChunk = (tileKey: string): void => {
    const separator = tileKey.indexOf(":");
    if (separator <= 0) return;
    const x = Number(tileKey.slice(0, separator));
    const y = Number(tileKey.slice(separator + 1));
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0) return;
    changed.add(`${Math.floor(x / chunkSize)}:${Math.floor(y / chunkSize)}`);
  };

  for (const [tileKey, quantity] of previous) {
    if (!next.has(tileKey) || next.get(tileKey) !== quantity) markChunk(tileKey);
  }
  for (const [tileKey, quantity] of next) {
    if (!previous.has(tileKey) || previous.get(tileKey) !== quantity) markChunk(tileKey);
  }
  return [...changed];
}

export function mergeProductPlacement(requested: string[], previous: string[], available: string[]): string[] {
  const availableIds = new Set(available);
  const visible = [...new Set([...requested, ...previous, ...available])].filter(id => availableIds.has(id));
  let index = 0;
  const savedSlots = [...new Set(previous)].map(id => availableIds.has(id) ? visible[index++] : id);
  return [...savedSlots, ...visible.slice(index)];
}

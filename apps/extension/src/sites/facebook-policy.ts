const flags = {
  blockAllReels: 'facebook.block-all-reels',
  hideDiscovery: 'facebook.hide-reels-discovery',
  hideHomeShelves: 'facebook.hide-reels-home-shelves',
} as const;

export type FacebookReelsMode = 'off' | keyof typeof flags;

export function facebookReelsMode(rules?: Readonly<Record<string, boolean>>): FacebookReelsMode {
  for (const mode of ['blockAllReels', 'hideDiscovery', 'hideHomeShelves'] as const) {
    if (rules?.[flags[mode]]) return mode;
  }
  return 'off';
}

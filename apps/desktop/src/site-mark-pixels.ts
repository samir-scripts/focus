// Font Awesome Free 6.7.2 adaptations (CC BY 4.0); see THIRD_PARTY_NOTICES.md.
// Fit pinned paths into 18×18 with aspect ratio preserved and one pixel of padding.
// Sample each cell at 4×4; set its bit when alpha coverage is at least 37.5%.
const rows = {
  youtube: '0 0 0 0 1fff8 3fffc 3fffc 7fffe 7fcfe 7f0fe 7f0fe 7fcfe 7fffe 3fffc 3fffc 1fff8 0 0 0 0',
  instagram: '0 0 7fe0 1fff8 18018 3600c 34f0c 31f8c 330cc 330cc 330cc 330cc 31f8c 30f0c 3000c 18018 1fff8 7fe0 0 0',
  x: '0 0 0 1c0fc e1d8 71b0 3b60 1ee0 cc0 d80 1b00 3780 67c0 6ce0 d860 1b030 3f038 0 0 0',
  reddit: '0 1f80 7fe0 fff0 18ff8 3cbfc 3fffc 7f0fe 60006 60006 630c6 730ce 7000e 38f1c 3c63c 1f0f8 fff8 7ffc 1ffc 0',
  facebook: '0 1f80 7fe0 fff0 1e7f8 3c1fc 3c0fc 7f8fe 7f8fe 7f8fe 7c03e 7c03e 7e03e 3f8fc 3f8fc 1f8f8 f8f0 78e0 1880 0',
  tiktok: '0 3c00 3c00 7c00 fc00 3fc00 3fc00 3fc80 3de0 3df8 3df8 3c3c 3c1c 3c1c 3c3c 1e7c 1ff8 ff0 3e0 0',
  whatsapp: '0 0 1f80 7fe0 e070 18018 18098 300cc 301cc 300cc 3018c 33b0c 33e08 19818 c018 e068 3ffc f0c 0 0',
  'google-search': '0 f00 7fc0 fff0 7ff8 2078 3c 1c 1e 7fc1e 7fc1e 7fc1e 3801c 3c03c 3e078 1fff8 fff0 7fe0 1f00 0',
};

export const siteMarkPixels = new Map(Object.entries(rows).map(([id, mask]) => [id,
  mask.split(' ').map((row, y) => {
    const bits = parseInt(row, 16);
    let path = '';
    for (let x = 0; x < 20;) {
      if (!(bits & (1 << x))) { x++; continue; }
      const start = x++;
      while (bits & (1 << x)) x++;
      path += `M${start} ${y}h${x - start}v1H${start}z`;
    }
    return path;
  }).join(''),
]));

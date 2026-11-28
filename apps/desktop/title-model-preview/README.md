# Packet 04 isolated fixture

From the repository root, run `npm ci` and then `npm run dev --workspace @focus/desktop`. Open <http://localhost:1420/title-model-preview/> at 960×640; narrow to 635px to inspect reflow. The fixture is a Vite development page, not a production route or build entry. The product's Sessions typewriter is separate.

Dark Cobalt matches the gear in the frozen [heading motion GIF](../../../docs/design/desktop-redesign/approved/reference/focus-sites-and-headers-motion.gif). The original Focus mesh proportions, pose, light and 4×4 ink screen are adapted from `mountHeading` in `docs/design/desktop-redesign/approved/desktop/index.html`; no archive files are loaded at runtime. The final Settings replay shows category headings rather than this gear.

Drag or focus the gear and use the arrow keys. Escape restores the reference orbit pose. The 22-second idle cycle holds the initial yaw for four seconds, then completes one eased turn. Drag and the 2.5-second hold after input suspend only the orbit; the 3.5-second bob keeps its phase, including through Escape. The fixture controls exercise runtime preference changes, concealment, unmount/remount and theme switching. Set reduced motion or forced colors in browser emulation; launch Chromium with `--disable-webgl` to inspect the software-rendered still. Inactive renderers schedule no animation frames; the title text is independent of the artwork.

The renderer consumes inherited palette tokens. A consumer that overrides them locally must change `themeKey` whenever its effective palette changes. Other props control illustrations and idle motion without remounting.

Pass an immutable `model` with `mesh` and `materials`; remount to replace it. Pack triangles as `x, y, z, material`, using the same zero-based material index on all three vertices. Each material names an inherited `#RRGGBB` CSS custom property from which both renderers derive the same five-tone ink ramp. The gear uses `['--accent', '--secondary']`. The origin is the center of rotation; the renderer fits the mesh inside the 56 px slot at every angle.

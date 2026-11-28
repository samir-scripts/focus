# Packet 04 isolated fixture

From the repository root, run `npm ci` and then `npm run dev --workspace @focus/desktop`. Open <http://localhost:1420/title-model-preview/> at 960×640; narrow to 635px to inspect reflow. The fixture is a Vite development page, not a production route or build entry. The product's Sessions typewriter is separate.

Dark Cobalt matches the frozen Settings heading gear. The original Focus mesh proportions, pose, light and 4×4 ink screen are adapted from `mountHeading` in `docs/design/desktop-redesign/approved/desktop/index.html`; no archive files are loaded at runtime. Compare with `node docs/design/desktop-redesign/approved/replay.cjs desktop 14912`, then open <http://127.0.0.1:14912/#Settings> and select Dark Cobalt if needed.

Drag or focus the gear and use the arrow keys. Escape restores the reference view. The 22-second idle cycle holds the initial yaw for four seconds, then completes one eased turn; bobbing has a separate 3.5-second period. The fixture controls exercise runtime preference changes, concealment, unmount/remount and theme switching. Set reduced motion or forced colors in browser emulation; launch Chromium with `--disable-webgl` to inspect the software-rendered still. Inactive renderers schedule no animation frames; the title text is independent of the artwork.

The renderer consumes inherited palette tokens. A consumer that overrides them locally must change `themeKey` whenever its effective palette changes. Other props control illustrations and idle motion without remounting.

Pass `mesh` as immutable triangle vertices packed `x, y, z, material` (0 for accent, 1 for secondary). Remount to replace the mesh.
The origin is the center of rotation; the renderer fits the mesh inside its slot at every angle.

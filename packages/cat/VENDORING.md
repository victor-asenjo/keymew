# Minimalist renderer assets

`vendor/cat.js` is Keymew's Three.js renderer for every art style (Minimalist is the default; Soft, Sketch and Sticker are shader looks), and `vendor/three.min.js` is
the Three.js build it runs on. Host pages load `three.min.js` before `cat.js`; the cat package drives the renderer
through `window.createCat` (see `src/local-reference.ts`) and keeps the SVG rig as a fallback and an
invisible hit layer.

`cat.js` keeps the string table from its original build at the top; everything after it is readable source and is
edited directly. Keymew additions: `petAt(x, y)` (pats started by the host, which owns the pointer), the body
staying upright while the paw reaches for the mouse, and held mouse buttons lit for as long as they are held.

The Three.js bundle retains its upstream copyright and license notice.

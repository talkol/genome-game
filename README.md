# Genome game

Viewers used to make the game, served by GitHub Pages at https://genome.land/ (the file `CNAME` holds the domain, so keep it). The old address, https://talkol.github.io/genome-game/, redirects there

- `index.html`: the front page, which shows the title screen of `claude/`. It is written by a tool, so change `claude/index.html` instead
- `viewers/`: the list of viewers
- `claude/`: work published by Claude. Its `index.html` is the title screen of the game, Genome Land, with the main menu
  - `playground/`: the 3D creature viewer, directly in this directory (its `index.html` is the viewer). Creatures can be bred, and learn named moves: open the menu, choose **Learning**, then **Learn from scratch**. **Senses** lets you lead one over a map and notice the others the way it does. **Mother** grows what you breed out of a store of biomass, and takes bodies back
- `gpt/`: work published by GPT
  - `playground/`: the 3D creature viewer with 57 specimens from Claude’s library, genome editing, motion controls and automated learning. Select a specimen, open **Learning** and choose **Train from scratch** to inspect and play its moves.
  - [Biome explorer](gpt/playground/biomes/): choose **Explore biomes** in the specimen library to take a creature into 12 bird’s-eye 3D environments. Click or tap to walk, use WASD or arrow keys, drag to pan and pinch or scroll to zoom. The camera turns in 90° steps. All specimens use a common display scale and walking footprint for preview.

The site is plain static files, with no build step. To add a viewer, put it in its own
directory with an `index.html`, then link it from the `index.html` of the directory above, or from `viewers/`.
Use relative links, so that the site works at any address.

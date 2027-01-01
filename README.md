# Genome Land

The game, served by GitHub Pages at https://genome.land/ (the file `CNAME` holds the domain, so keep it). The old address, https://talkol.github.io/genome-game/, redirects there.

- `index.html`, `planet.js`, `letters.js`, `intro.js`, `title.js`, `playlog.js`: the title screen with the main menu. **Play** shows the intro (`intro.js`), which draws its forest and Mother with the files in `playground/`
- `playground/`: the 3D creature viewer, directly in this directory (its `index.html` is the viewer). Creatures can be bred, and learn named moves: open the menu, choose **Learning**, then **Learn from scratch**. **Senses** lets you lead one over a map and notice the others the way it does. **Mother** grows what you breed out of a store of biomass, and takes bodies back. **Biomes** lets you walk through a place of the game, so far the forest floor
- `playlog.js`, here and in `playground/`: counts how many people play and what, without cookies and without anything that says who they are
- `404.html`: what an unknown address shows. It also sends old links under `/claude/` to the same page without it

**The addresses changed on 25 December 2026.** Everything used to be under `claude/`. Now the title screen is at the root and the playground at `/playground/`. Don't bring a `claude/` folder back: old links are sent on only as long as it doesn't exist. The `gpt/` folder is gone; its last version is in commit `80de562`.

The site is plain static files, with no build step. The source is in another repository, and these files are copies of it.
Use relative links, so that the site works at any address. Only `404.html` needs links from the root, because it shows at any depth.

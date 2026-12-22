// The visual styles. Each look is a full set of values; settings change copies of these.
const Looks = (() => {
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const base = {
    aa: 1, blend: 1, flow: 1, pose: 1, motion: 1,
    ink: 1, inkWidth: .7, lineZoom: 1, creases: .75, inkColour: .55, wobble: .7, boil: 0, detail: 1, detailInk: .85,
    lightAngle: -38, lightHeight: 52, bands: 3, soft: .12, shadow: .85, ao: .75, rim: .1, gloss: 1, sss: .35, night: 0, hatch: 0, halftone: 0,
    marks: 1, mottle: .8, veins: 1, relief: .5, emblem: 1, xray: 0,
    mute: .85, sat: 1, bright: 1, tintAmt: 0, contrast: 0,
    ground: 1, pebbles: 1, earth: 1 /* solid land under the feet, 0 for the bottom of the sea */, grass: 0 /* patches of grass instead of darker earth */, bg: 0,
    paper: .7, wash: 0, paint: 0, bloom: 0, dof: 0, misprint: 0, fringe: 0, grain: 0, vignette: .08, pixel: 0,
    light: hex('#fffaf0'), shTint: hex('#8d7a98'), rimCol: hex('#fff2dc'), inkCol: hex('#3a2c38'), bgA: hex('#f8ead6'), bgB: hex('#f0dcc4'), groundCol: hex('#e8d3b8'), tint: hex('#ffffff'),
    ui: 'light'
  };
  const mk = (id, name, note, o) => ({ id, name, note, v: { ...base, ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' && v[0] === '#' ? hex(v) : v])) } });
  const list = [
    mk('plate', 'Field plate', 'Ink line, flat colour and soft cel shadow on warm paper. The closest to the concept sheet.', {}),
    mk('dusk', 'Desert dusk', 'The same drawing set in a world: haze, a low moon and long shadows.', { bg: 1, bgA: '#e9a88b', bgB: '#f6d9b0', groundCol: '#d59b7c', shTint: '#6f5a8c', light: '#ffe9cb', inkCol: '#38233f', lightHeight: 30, lightAngle: -58, bands: 2, soft: .04, rim: .35, rimCol: '#ffe0b0', paper: .35, wobble: .45, mute: .7, sat: 1.12, bloom: .15, vignette: .25 }),
    mk('wash', 'Watercolour', 'Pigment that pools and bleeds, with a loose pencil line.', { wash: 1, ink: .55, inkColour: .85, wobble: 1.25, detailInk: .55, bands: 2, soft: .45, mottle: 1.3, paper: 1.3, ao: .5, bgA: '#fbf6ec', shTint: '#8f8fb4', gloss: .6, relief: .25, vignette: 0, pebbles: .4 }),
    mk('engraving', 'Engraving', 'One ink. All tone comes from lines that follow the body.', { hatch: 1, tintAmt: 1, tint: '#f3e7cf', bright: 1.02, mute: 0, bands: 0, soft: .3, inkCol: '#2b2320', inkColour: 0, wobble: .35, detailInk: .9, mottle: .2, marks: .7, paper: 1.2, gloss: 0, sss: 0, rim: 0, bgA: '#f1e5cd', emblem: .5, pebbles: .5 }),
    mk('clay', 'Clay maquette', 'No line at all: soft studio light, real shadows, shallow focus.', { bg: 3, bgA: '#d9cfc4', bgB: '#a99c92', ink: 0, detail: .35, detailInk: .4, inkColour: 1, bands: 0, soft: .5, relief: 1.1, mottle: .35, ao: 1, shadow: 1, rim: .35, gloss: .8, sss: .7, dof: .35, paper: 0, mute: .55, sat: 1.05, shTint: '#6a5a68', contrast: .25, vignette: .4, grass: 1, lightHeight: 46 }),
    mk('glow', 'Night bloom', 'Deep water light. Edges and organs glow, colours turn cold.', { bg: 2, bgA: '#17405a', bgB: '#070d1e', night: 1, light: '#8fb9cf', shTint: '#1b2450', rimCol: '#54e6dc', rim: 1.25, inkCol: '#050a18', inkColour: .15, ink: .8, bands: 0, soft: .4, sss: 1, gloss: 1, bloom: .8, mute: .2, sat: 1.2, ground: 0, pebbles: 0, paper: 0, vignette: .6, grain: .15, emblem: 1, ui: 'dark' }),
    mk('xray', 'Anatomy', 'Skin turned to glass, showing the bones and organs the genome really placed.', { xray: 1, bg: 3, bgA: '#16283a', bgB: '#0b1420', light: '#e8f4ff', shTint: '#4a6488', inkCol: '#0b1722', inkColour: .1, ink: .75, rim: .9, rimCol: '#8fd0ea', bands: 0, soft: .3, bloom: .35, paper: 0, ground: 0, pebbles: 0, mottle: .3, detailInk: .25, mute: .3, vignette: .35, marks: .5, ui: 'dark' }),
    mk('riso', 'Risograph', 'Two-pass print: dots for shadow, plates slightly out of register.', { halftone: 1, misprint: .6, bands: 2, soft: .03, ink: 1, inkCol: '#2d3a7c', inkColour: 0, shTint: '#e0708a', light: '#fffdf0', mute: .1, sat: 1.3, bgA: '#f6efdf', paper: 1, grain: .5, wobble: .2, mottle: .4, ao: .4, gloss: .4, pebbles: .5 }),
    mk('oil', 'Gouache', 'Thick dabs of paint, the line mostly lost in the brushwork.', { paint: 1, ink: .4, inkColour: .9, wobble: 1, detailInk: .25, bands: 4, soft: .3, bg: 1, bgA: '#9db7b0', bgB: '#efdcb4', groundCol: '#a49a70', shTint: '#5d5a86', light: '#fff0cc', mottle: 1.5, relief: .8, paper: .8, rim: .3, sat: 1.1, mute: .6, vignette: .2, pebbles: .3 }),
    mk('pixel', 'Pixel plate', 'The field plate resampled to a coarse grid with a small palette.', { pixel: .45, lineZoom: .3, paper: 0, wobble: 0, detailInk: .5, bands: 3, soft: 0, mottle: .5, relief: .2, sat: 1.15, mute: .6, vignette: 0 })
  ];
  // The backdrop says where a move happens: the warm paper of the field plate for land, blue-grey for water, nearly white for air.
  // One set for each kind of backdrop (paper, desert, deep water, studio), and one for looks that are drawn on the dark.
  const PLACE = {
    land: [['#f8ead6', '#f0dcc4', '#e8d3b8'], ['#e9b98b', '#f8e2b8', '#d59b7c'], ['#5a4526', '#1d140a', '#4a3820'], ['#f7e6ca', '#ddc096', '#e0c6a0']],
    water: [['#879fad', '#6f8998', '#768d9a'], ['#5f8197', '#a3bfca', '#587789'], ['#17405a', '#070d1e', '#17405a'], ['#8ea8b6', '#4f6b7c', '#647f8e']],
    air: [['#f1f8fc', '#e2eff7', '#dce8ef'], ['#a9d2ea', '#f4fafd', '#c4d6df'], ['#5b8299', '#1b3346', '#4a6c80'], ['#f6fbfe', '#c6ddea', '#d3e2ea']]
  }, NIGHT = { land: ['#43351f', '#191208', '#43351f'], water: ['#1a3a50', '#0a1723', '#1a3a50'], air: ['#48687c', '#1d3140', '#48687c'] };
  const tones = Object.fromEntries(Object.keys(PLACE).map(k => [k, [...PLACE[k], NIGHT[k]].map(a => a.map(hex))]));
  function scene(v, at) { // at: { land, water, air }, how far each has taken over, 0 to 1. Returns the values with their backdrop changed
    const o = { ...v }, set = v.ui === 'dark' && v.bg !== 2 ? 4 : v.bg; for (const k in tones) { const w = at[k] || 0; if (w > .001) ['bgA', 'bgB', 'groundCol'].forEach((c, i) => { o[c] = o[c].map((x, j) => x + (tones[k][set][i][j] - x) * w); }); } o.earth = v.earth * (1 - (at.water || 0)); return o;
  }
  const place = c => c.place === 'water' || c.place === 'air' ? c.place : 'land';
  return { base, list, scene, place, get: id => list.find(l => l.id === id) || list[0] };
})();
if (typeof module !== 'undefined') module.exports = Looks;

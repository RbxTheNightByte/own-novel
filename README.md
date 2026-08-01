# ECHOES // THE LAST PAGE — Dark Visual Novel

> *Some stories don't want to be read. Some want to read you.*

A fully-featured dark visual novel built from scratch in vanilla JavaScript. Cinematic, bleak, gorgeous, and obsessively configurable. No engine dependencies, no build step — just open `index.html`.

## 🌧️ Premise

Ashford has rained for 11 days straight. The kind of rain that erases ink.

You are **Elara Voss**, 26, former municipal archivist. Your sister Mira disappeared on day one, leaving a ledger with pages cut out. The last line says: *“Don’t let him finish writing me.”*

You trace it to the **Redacted Library** — a library for discarded memories. There you meet:

- **LIR** — a page that fell out, a girl who appears where she's remembered
- **The Curator / Doctor** — mask, bone pen, gentleman monster who files people

Your sanity is a resource. Your trust in Lir changes truth.

5 endings, 30+ nodes, secrets hidden in Dewey Decimal.

---

## 🎮 How to Play

Just open it:

```bash
# Option 1: double click index.html
# Option 2: local server
python -m http.server
# then visit http://localhost:8000
```

Or deploy the folder to Netlify / Vercel / GitHub Pages — it's static.

### Controls

- **Click / Space / Enter** — Advance dialogue, complete typewriter
- **H** — Hide UI for screenshots
- **Esc** — Main menu / close modals
- **P** — Preferences
- **F5 / Ctrl+S** — Quick Save
- **F9** — Quick Load
- **Ctrl (hold)** — Skip mode
- **Choices** — hover cards, click; locked choices show requirements

---

## 🧠 Engine Features (All Implemented)

### Core VN
- [x] Cinematic background crossfade + Ken Burns slow zoom + blur param
- [x] Character slots (L/C/R) with speaking highlight (brightness, lift, glow) & shadow
- [x] CG event layer (ritual, bloodrain, void)
- [x] Typewriter with smart tag parsing, punctuation pacing, fast-forward on second press
- [x] Dialogue history (120 entries) click to jump back
- [x] Choices with requirement gating: `reqFlag`, `reqSanityMin/Max`, `reqTrust`
- [x] Flag system, sanity (0-100) affecting visuals & endings, trust_lir
- [x] Effects: shake, flash (white/red/black/gold), chromatic aberration pulse, vignette
- [x] Particle system: rain (city), dust motes (library), void threads (void)
- [x] Auto-play & Skip indicators with separate speeds

### Save System
- 12 manual slots + AUTO + QUICK (localStorage JSON)
- Slot shows thumbnail, chapter, timestamp, preview text, sanity %
- Right-click to delete, auto-save every node change
- Global progress persists: unlocked CGs & endings across playthroughs

### Preferences — 22 options in 4 tabs
**DISPLAY:** Fullscreen, blur 0-10, transition speed, window opacity, screenshake, film grain, chromatic aberration, vignette intensity, font size, sanity meter toggle, chapter toggle  
**AUDIO:** Master/BGM/SFX/Voice sliders, rain FX enhancer, Test Audio Landscape  
**GAMEPLAY:** Text speed, auto speed, auto after choices, skip unread toggle, skip speed multiplier, confirm exit  
**ACCESSIBILITY:** Dyslexia font, Large text, High contrast, Reduce motion (disables all transitions & FX), Disable gore/blood

All prefs apply live via CSS variables and classes.

### Audio (WebAudio procedural)
- No MP3 needed — location-based drones: city = 55Hz saw + filtered noise rain, library = warm saw + sine, hospital = 44Hz beating + fluorescent hum, void = sub sine choir
- SFX: click (880Hz sine), page turn (1200→200 sweep + bandpass), heartbeat, glitch
- Volume respects master * category, suspends correctly

### Gallery / Endings
- CG grid with LOCKED blur + unlock on seeing
- Ending chips: LIBRARIAN / CO-AUTHOR / OBLIVION / SEVERANCE / ARCHIVE & BLOOD (secret)

### Narrative Design
- **Ending A LIBRARIAN:** sanity <90, become Curator
- **Ending B CO-AUTHOR:** trust ≥40 & sanity ≥30, bittersweet hope
- **Ending C OBLIVION:** sanity <40, burn everything
- **Ending D SEVERANCE:** truth bomb, bleak
- **Ending E SECRET ARCHIVE & BLOOD:** requires `found_ledger` flag + trust ≥25 — uses Dewey 818.5403 exploit

Hidden ledger found only if perceptive choices taken.

---

## 🎨 Visual Design

- Palette: `#07070b` bg, `#11111aee` glass panels, `#ff2a4a` accent, `#e9c78a` gold, `#e8e2d8` text
- Fonts: Cormorant Garamond (title), Inter (UI), JetBrains Mono (meta), Crimson Pro (body)
- FX: SVG noise grain (animated), radial vignette, repeating scanlines, chromatic split overlay, backdrop-filter blur glassmorphism, drop-shadow depth
- Character sprites: AI-generated dark VN style, 3 positions with `filter: brightness()` speaking state
- Responsive: on <900px, sides hide, center only

---

## 📁 Structure

```
/
├── index.html    — Full UI shell, menus, modals, 5 screens
├── style.css     — 700+ lines, complete design system, responsive, accessibility variants
├── story.js      — Declarative story graph (40 nodes), characters, BGs, CGs, conditions
├── engine.js     — VNEngine (save, prefs, typing, transitions) + AudioManager + ParticleSystem
└── assets/
    ├── bg_rainy_city.jpg
    ├── bg_library.jpg
    ├── bg_void.jpg
    ├── bg_hospital.jpg
    ├── char_elara.png
    ├── char_lir.png
    ├── char_doctor.png
    ├── cg_ritual.jpg
    ├── cg_bloodrain.jpg
    └── cg_ending_void.jpg
```

No build, no npm. Pure ES modules.

---

## 🔧 Extend It

Add node in `story.js`:

```js
my_node: {
  id:"my_node",
  chapter:"CHAPTER IV // YOUR CHAPTER",
  bg:"library",
  chars:[{id:"elara", pos:"left", visible:true, speaking:true}],
  speaker:"ELARA",
  text:"New line with <span class='em'>emphasis</span>.",
  next:"next_node",
  onEnter:(s)=>{ s.sanity-=5; s.flags.newFlag=true; },
  effect:{type:"shake", intensity:1}
}
```

Add choice:

```js
choices:[
  { text:"Do thing", next:"a", trustDelta:10, sanityDelta:-5, setFlag:{didThing:true} },
  { text:"Secret", next:"secret_end", reqFlag:"found_ledger", reqTrust:30, hint:"Needs ledger" }
]
```

---

## ⚠️ Content Warning

Psychological horror, depression & dissociation allegory, implied self-harm memory (bridge episode, non-graphic), abandoned hospital, mild body horror (ledger of skin — disabled via gore toggle). No jump-scare audio >85dB. All motion respects `pref-reduce`.

---

## 📜 License

MIT — use this as your own novel starter. Replace `story.js` with your script and generate your own BGs/chars.

Built for Arena — Dark Visual Novel Challenge.  
Engine v0.9 DARK / "Built for the Void"

Enjoy the rain.

# 🐦 Flip Flop Bird

A cute one-button **Flappy Bird** game built with HTML5 Canvas + vanilla JavaScript.
Flap your way through the pipes, chase the medal, and beat your best score!

## ▶️ Play

Just open `index.html` in any browser — no build step, no dependencies.

Or serve it locally:

```powershell
npx serve .
# or
python -m http.server 8000
```

Then visit http://localhost:8000

## 🎮 Controls

| Action | Keys / Input |
| --- | --- |
| Flap | `Space`, `↑`, `W`, click, or tap |
| Pause / resume | `P` |
| Restart | `R` |
| Start (ready / game over) | `Enter` |

## ✨ Features

- Smooth physics — gravity, flap lift, rotation, screen shake + hit flash
- Animated flip-flop wing, clouds, rolling hills and scrolling ground
- Score + persistent **best score** & sound preference (`localStorage`)
- Medals: 🐣 Bronze → 🥈 Silver → 🥇 Gold → 🏆 Platinum
- Speed slowly ramps up as your score grows
- Retro sound effects synthesized with WebAudio (no audio files)
- Fully responsive & touch-friendly — works great on mobile

## 📁 Project structure

```
flip-flop-bird-game/
├── index.html   # page layout + overlays (ready / game over)
├── style.css    # styling
├── game.js      # game engine (physics, pipes, drawing, input, sound)
└── README.md
```

## 🚀 GitHub Pages

This repo is ready for GitHub Pages: enable **Settings → Pages → Deploy from branch (`main`, `/root`)**
and your game will be live at `https://<username>.github.io/flip-flop-bird-game/`.

## 📄 License

MIT — free to use, remix, and share.

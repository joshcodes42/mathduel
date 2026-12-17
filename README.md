# mathduel

Multiplayer (1–4 players) arithmetic sprint. Everyone gets the same seeded problem
sequence and the same clock; answers auto-submit when correct; live scoreboard; rematch.

**Stack:** Vite + React + TS + Tailwind. No backend: the room creator's browser is the
host, other players connect peer-to-peer over WebRTC via [PeerJS](https://peerjs.com)
(its free public cloud server is used only for signaling).

## Run

```sh
npm install
npm run dev      # http://localhost:5173
npm run build    # static site in dist/
```

## Play

1. Create room → share the 5-letter code or the invite link.
2. Friends open the link (or enter the code) and join (max 4).
3. Host picks ops / ranges / duration and hits Start.

## Deploy (free)

Live at https://joshcodes42.github.io/mathduel/ (GitHub Pages, `gh-pages` branch).

```sh
npm run deploy   # builds and pushes dist/ to the gh-pages branch
```

## Limits

- If the host closes their tab, the room ends.
- Some strict corporate/campus NATs block WebRTC without a TURN relay; mobile hotspot usually works.
- Scores are client-reported (it's for friends, not ranked play).

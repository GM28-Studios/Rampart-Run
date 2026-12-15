# Rampart Run

Open `index.html` in a modern browser for Solo Defense, Iron Siege, the UTC Daily Challenge, or Pass & Play. The page includes the art, fonts, rules, and sound. The home screen’s download button makes a fresh standalone copy.

Build towers on grass and barricades on the lane. Clear 15 waves to win. Spend coins from defeated raiders and completed waves on new defenses and level 2 and 3 upgrades.

## GitHub Pages

Put `index.html` at the root of `main`. In the repository’s Pages settings, choose branch deployment from `main` and `/ (root)`. All offline modes work from that one file.

## Online rooms

The room server requires Node.js 20 or newer and uses only built-in Node modules.

1. Keep `server.mjs` next to `index.html` and run `node server.mjs`.
2. Open `http://localhost:8080`. From separate browser sessions, host a room and join using its code or invite link.
3. For internet play, deploy these two files to a Node host with HTTPS. The default port is 8080. A hosting provider can set `PORT`. The server serves the game and its API together so this public URL is ready for players.
4. To keep GitHub Pages as the public game address, set the `rampart-server` meta tag in the Pages copy of the HTML to your Node host’s HTTPS origin, for example `https://rooms.example.com`. Set `PUBLIC_ORIGIN` on the Node host to your Pages origin such as `https://yourname.github.io`, excluding the repository path. Upload the updated HTML to Pages. Players still only enter a name and room code.

Use one running server instance for a set of rooms. Active rooms live in memory and expire after 24 hours without traffic or after a server restart. Completed standings are written to `data/standings.json`. To keep them across deploys, set `DATA_FILE` to an absolute filename on a persistent volume. Standings use the display names supplied in the room.

## Editable source

The ready-to-run `index.html` is generated from `frame.html`, `scene.js`, `board.js`, `client.js`, `engine.js`, and the included fonts. Run `python3 build.py` from any directory to regenerate it. The server reads its rules engine from the built HTML, so deploy both revised files together if the shared rules change. Font licenses are included in `fonts/`.

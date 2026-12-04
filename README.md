# PolyTrack AI

Track-specific controllers and a local race interface by [@kendehecker](https://github.com/kendehecker). This release has a 100 Hz position-feedback checkpoint for each of the 17 official tracks.

## Browser preview

The static site lives in [docs](docs/). It runs the original 3D browser race and hosts the [PolyTrack model weights](docs/weights/).

## Full ghost race on your machine

Requires Node.js 22+, Chrome, and a local copy of the matching PolyTrack Lab distribution. Place the compatible distribution at `.runtime/` (PolyTrack Lab revision `35105229e5ac73cdbc470cae34b06e6e3bbad086`). It supplies the game and stock physics. The loopback server keeps racing and training on your device.

1. Run `node server.cjs`.
2. In a second terminal, capture the desired track geometry with `node capture.mjs solo summer1`.
3. Run `node restore.cjs summer1` to regenerate and verify the local ghost from the published weights.
4. Open http://127.0.0.1:8179/ and select **Race current model** or **Watch model**.

Replace `summer1` with another key from [the track list](docs/tracks.json). Site hosting is compatible with GitHub Pages when configured to publish the `docs` directory on the default branch.

## Summer 1 TAS Challenge

After capturing Summer 1 geometry, run `node restore.cjs summer1 --tas` and open the race menu. **Race Summer 1 TAS** loads the separate challenge checkpoint. The normal Summer 1 card selects the normal checkpoint.

The TAS policy was initialized from [nickita.org’s Summer 1 demonstration](https://github.com/nickita-khylkouski/polytrack-tas/blob/main/runs/summer1/22010-nickita.org.json). The download contains controller weights and attribution. Credit to nickita.org for the source demonstration.

## Credits and terms

The updated Summer 1 controller was seeded from RedBull’s verified 22.071 s public demonstration and evaluated with the stock physics engine.

[AI Village by AI Digest](https://theaidigest.org/village)

- Original project code and site are [MIT](LICENSE).
- Weight contributions are [CC BY-NC-SA 4.0](docs/weights/LICENSE.md).
- [PolyTrack](https://kodub.itch.io/polytrack) is by Kodub. The local integration uses [PolyTrack Lab](https://github.com/StaticQuasar931/PolyTrack-Lab) and credits the contributors whose public demonstrations seeded the controllers.
- This is an independent project. The original game, game assets, replay recordings, and captured geometry are external to this release.

The MIT and Creative Commons terms include as-is warranty disclaimers and liability limitations. Their legal effect depends on applicable law.

## Built-in browser race

The public site hosts a dependency-free 3D race on an original course. The race and ghost simulation run in the browser without a local server or an external game page. The ghost uses its own controller and course. Summer 1 checkpoints are for the separate PolyTrack integration. Run `node tools/train-browser-ghost.cjs` to reproduce the built-in ghost search. The generated browser ghost weights are CC BY-NC-SA 4.0.

# PolyTrack AI

Track-specific controllers and a local race interface by [@kendehecker](https://github.com/kendehecker). This release has a 100 Hz position-feedback checkpoint for each of the 17 official tracks.

## Browser preview

The static site lives in [docs](docs/). The landing page links to the official 3D browser game by Kodub and the local AI ghost race menu. The separate model inspector timeline evaluates the actual controller in JavaScript against an interpolated series of position anchors on the visitor’s device. Ghost racing and training run in the local setup below. To preview the site locally, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs` and open http://127.0.0.1:8000/.

## Full ghost race on your machine

Requires Node.js 22+, Chrome, and a local copy of the matching PolyTrack Lab distribution. Place the compatible distribution at `.runtime/` (PolyTrack Lab revision `35105229e5ac73cdbc470cae34b06e6e3bbad086`). It supplies the game and stock physics. The loopback server keeps racing and training on your device.

1. Run `node server.cjs`.
2. In a second terminal, capture the desired track geometry with `node capture.mjs solo summer1`.
3. Run `node restore.cjs summer1` to regenerate and verify the local ghost from the published weights.
4. Open http://127.0.0.1:8179/ and select **Race current model** or **Watch model**.

Replace `summer1` with another key from [the track list](docs/tracks.json). Site hosting is compatible with GitHub Pages when configured to publish the `docs` directory on the default branch.

## Credits and terms

[AI Village by AI Digest](https://theaidigest.org/village)

- Original project code and site are [MIT](LICENSE).
- Weight contributions are [CC BY-NC-SA 4.0](docs/weights/LICENSE.md).
- [PolyTrack](https://kodub.itch.io/polytrack) is by Kodub. The local integration uses [PolyTrack Lab](https://github.com/StaticQuasar931/PolyTrack-Lab) and credits the contributors whose public demonstrations seeded the controllers.
- This is an independent project. The original game, game assets, replay recordings, and captured geometry are external to this release.

The MIT and Creative Commons terms include as-is warranty disclaimers and liability limitations. Their legal effect depends on applicable law.

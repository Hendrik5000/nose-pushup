# Neonhain City Drive: external art sources

## Integrated

**Asphalt 02** by Rob Tuytel, distributed by [Poly Haven](https://polyhaven.com/a/asphalt_02) under [CC0 1.0](https://polyhaven.com/license).

The 1K JPG diffuse and OpenGL normal images (asphalt_02_diff_1k.jpg and asphalt_02_nor_gl_1k.jpg) were resampled to 128×128, vertically reoriented for the game, and packed in RGB as diffuse luminance / normal X / normal Y. The atlas is embedded as byte data in the protected game. The game makes no network requests; road markings and collisions are unchanged. Lower render scales keep the procedural material.

## Audited, not integrated

- [Generic passenger car pack](https://github.com/TUM-VT/Sumonity-PassengerCars/blob/main/README.md), by [Comrade1280 at Sketchfab](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5), CC BY 4.0. Use only after model/texture provenance and performance are verified; preserve attribution and note changes. Unity scripts are not part of this proposal.
- [Kenney Car Kit](https://kenney.nl/assets/car-kit), CC0. Stylized, rather than a candidate for the detailed player-car model.

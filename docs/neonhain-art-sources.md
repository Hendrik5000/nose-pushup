# Neonhain Vector (früher Neonhain City Drive): external art sources

## Integrated

**Asphalt 02** by Rob Tuytel, distributed by [Poly Haven](https://polyhaven.com/a/asphalt_02) under [CC0 1.0](https://polyhaven.com/license).

The 1K JPG diffuse and OpenGL normal images (asphalt_02_diff_1k.jpg and asphalt_02_nor_gl_1k.jpg) were resampled to 128×128, vertically reoriented for the game, and packed in RGB as diffuse luminance / normal X / normal Y. The atlas is embedded as byte data in the protected game. The game makes no network requests; road markings and collisions are unchanged. Lower render scales keep the procedural material.

**Linden Sedan** is an adaptation of **“Generic passenger car pack” by Comrade1280**, [original on Sketchfab](https://sketchfab.com/3d-models/generic-passenger-car-pack-20f9af9b8a404d5cb022ac6fe87f21f5), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The input is [sedan.fbx from TUM-VT/Sumonity-PassengerCars](https://github.com/TUM-VT/Sumonity-PassengerCars/blob/92be5975162ff9348c96d76dd6077321dce013dc/models/import/sedan.fbx) ([license notice](https://github.com/TUM-VT/Sumonity-PassengerCars/blob/92be5975162ff9348c96d76dd6077321dce013dc/LICENSE.txt)).
Neonhain reorients and scales the model, quantizes its indexed geometry, assigns its own paint, glass, wheel and lamp materials, and uses one wheel mesh for four independently animated wheels. The body has 4,754 triangles and the four wheels have 592 each (7,122 total). No Unity code, external dependencies, or third-party image textures are taken from the source repository. The credit is also shown in the in-game Garage.

Rebuild the embedded data offline with Blender (factory startup and autoexec disabled), the trusted pinned FBX and scripts/pack-neonhain-sedan.py. The converter validates the downloaded FBX against the source git-lfs digest. The game itself never loads FBX or calls a remote server for this model.

**Grass 001** by [ambientCG](https://ambientcg.com/view?id=Grass001), released under [CC0 1.0](https://docs.ambientcg.com/license/). Neonhain uses the colour map from the 1K JPG archive. It is resized to 128×128, vertically reoriented for the game, and packed inline as RGB bytes. The two differently scaled samples are blended at intermediate distances; lower graphics settings use the existing procedural base. The bent blade mesh and wind are original to Neonhain; no ambientCG scripts, network loading, or distribution dependencies are used.

**Wall photographs** from [Poly Haven](https://polyhaven.com/license), all CC0 1.0: Large Red Bricks and Marble 01 by Rob Tuytel, Concrete Slab Wall by Dimitrios Savva, Whitewashed Brick by Charlotte Baglioni. The 512 px colour images come from the CC0 npm package `fitout-assets`. Neonhain converts them to greyscale WebP (about 100 KB in total), evens out their brightness, embeds them as base64 and packs them into the four channels of one texture at start. Local wall colours stay in the vertices. If a browser cannot decode them, the drawn walls remain. The package itself is not a dependency.

**People and dogs** from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (commit 0943055db6ec570bcef9f2c8b41c9e5467c808f9), Copyright (c) 2020 Microsoft, MIT License. 17 adult figures, a beagle and a German shepherd are listed with their source folders in scripts/neonhain-people.json. scripts/pack-neonhain-people.mjs reduces meshes, skeletons and motion clips; scripts/pack-neonhain-art.py resizes the pictures and writes src/assets/neonhain/city-art.bin (8.4 MB, format NHA1). The player figure Kai combines the body of Male_Adult_09 with the head of Male_Adult_06; the scripts add stronger arms and shoulders, a short beard, a matching skin tone and a shirt without print. The licence text lies next to it in src/assets/neonhain/LICENSE-microsoft-rocketbox.txt.

**Large wall and ground surfaces** in the same package are Poly Haven pictures, all CC0 1.0, taken from the CC0 npm package fitout-assets 1.2.0: Large Red Bricks, Marble 01 and White Plaster 02 (Rob Tuytel), Whitewashed Brick, Marble Tiles and Interior Tiles (Charlotte Baglioni), Terrazzo (Amal Kumar), Smooth Concrete Floor, Concrete Slab Wall and Oak Planks (Dimitrios Savva), Clay Plaster and Dark Wooden Planks.

The package is not part of the game document. The Alo games page loads it and hands it to the sandboxed frame by message; without it the game keeps its drawn figures and plain walls.

## Audited, not integrated

- [Kenney Car Kit](https://kenney.nl/assets/car-kit), CC0. Stylized, rather than a candidate for the detailed player-car model.

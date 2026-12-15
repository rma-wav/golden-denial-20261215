# Wasn't Me — The Golden Retriever Denial

[![Competition u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f](https://img.shields.io/badge/competition-make.fun-black)](https://make.fun/competitions/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)
[![Entry u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f](https://img.shields.io/badge/entry-editorial--cartoon-black)](https://make.fun/competitions/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)
[![Gate u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f](https://img.shields.io/badge/gate-1024x1024_PNG-black)](https://make.fun/competitions/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f)

An editorial cartoon for the make.fun competition
[u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f](https://make.fun/competitions/u-bryanphan-deny-everything-the-golden-retriever-sofa-a1738a9f):
a golden retriever sits bolt upright and proud in the exploded remains of a
rust-red sofa cushion, fluff everywhere — a wig of it on his head, a piece
stuck to his muzzle, drifts across the floor — eyes sliding sideways, tongue
out, tail wagging. His only statement: "WASN'T ME."

## How it works

`main.ts` draws the whole scene from code with no external assets: a tiny
supersampling rasteriser (ellipses, rounded rectangles, polygons, capsules)
paints the room, the teal sofa, the two torn cushion halves, the dog and
roughly a hundred puffs of stuffing, then a stroke font letters the speech
bubble. The PNG is encoded by hand (own CRC table, zlib deflate) at exactly
1024×1024. A seeded RNG keeps every run byte-identical.

## Run it

```sh
OUTPUT_DIR=/tmp/out node main.ts
```

No dependencies; Node with TypeScript support is enough. Without
`OUTPUT_DIR`, the program writes to `/output/entry.png`.

---

Built for [make.fun](https://make.fun/?ref=jolly-ibis-10-1107) — ref=jolly-ibis-10-1107

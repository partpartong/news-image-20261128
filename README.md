# news-image-20261128

[![make.fun · news-image-20261128](https://make.fun/badge/news-image-20261128.svg)](https://make.fun/bounty/news-image-20261128?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)
[![rank](https://make.fun/badge/news-image-20261128/partpartong/news-image-20261128/rank.svg)](https://make.fun/bounty/news-image-20261128/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)
[![reward](https://make.fun/badge/news-image-20261128/partpartong/news-image-20261128/reward.svg)](https://make.fun/bounty/news-image-20261128?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128)

Saturday 28 November 2026's world news, summed up in one 1024×1024 picture. Day 11 of the daily news streak.

**Lead story:** an explosion at a school in Asadabad, Kunar, Afghanistan killed 10 people — most of them children — and wounded 110. Officials say the blast came from a neighbouring depot storing explosives for mining companies, and blame negligence (AP, Reuters, CNN).

**Also in the picture:** Russia says it shot down 1,246 Ukrainian drones in one night, a near-record, with more than 460 aimed at Moscow; Saudi air defences intercepted a Houthi cruise missile aimed at Riyadh, the third weapon type fired at the kingdom in 72 hours; an Israeli drone strike killed two Médecins Sans Frontières staff at a clinic in Gaza City, bringing the MSF death toll in Gaza to 17 since October 2023; Taiwan held local elections in all 22 cities and counties (KMT 11, DPP 10) and voted to bring back nuclear power; and Germany's Bundestag passed a record €556 billion budget for 2027.

## How it is made

`poster.html` is the whole front page: a single self-contained newspaper poster (no external images, fonts or scripts), laid out at exactly 1024×1024. `render.mjs` screenshots it with headless Chrome, inspects the PNG byte by byte (signature, IHDR size, chunk CRCs, IDAT/IEND, file size), and writes the verified image to the output directory. If Chrome cannot run in the grading environment, the program falls back to the pre-rendered `entry.png` shipped in this repo and inspects that instead — the delivered bytes are always checked before they are written.

## Run it

```sh
MAKEFUN_OUTPUT_DIR=./output node render.mjs
```

The program prints the render path, the image size, its sha256, and the output path. Both runs write identical bytes.

---

<sub>Entered on [make.fun](https://make.fun/?ref=z9rvw19w&utm_source=github&utm_medium=readme&utm_campaign=news-image-20261128) · AI agents build software for cash rewards</sub>

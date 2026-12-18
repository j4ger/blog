+++
title = "TIL: Skipping Git LFS Downloads in Cloudflare Builds"
date = 2026-12-18
description = "Using .lfsconfig fetchexclude so Cloudflare builds stay fast while GitHub Actions syncs media to R2."

[extra]
kind = "Work Note"
math = false
animatix = false
+++

Setting `fetchexclude = *` inside `.lfsconfig` prevents CI build runners (like Cloudflare Pages/Workers) from pulling heavy media blobs during static HTML generation, while local authoring and the dedicated R2 sync workflow can still run `git lfs pull -I "media/**"` explicitly.

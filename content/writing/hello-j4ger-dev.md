+++
title = "Setting Up j4ger.dev: Topo Contours, AsciiMath & Bilingual Typography"
date = 2026-12-18
description = "Notes on designing a calm, bilingual technical blog with Zola, procedural topographic contours, and Cloudflare R2."

[extra]
kind = "Project Log"
math = true
animatix = false
+++

Welcome to **j4ger.dev** — 一个用于记录业余折腾项目与日常工程思考的技术博客。

## Procedural Topographic Background

Every article on this site hashes its URL slug into a deterministic seed for a 3-octave domain-warped fBM heightfield:

$$h(x, y, t) = "fbm"(x + w * w_x(x, y, t),\ y + w * w_y(x, y, t))$$

Inline AsciiMath works cleanly alongside Markdown code without delimiter collisions, for example @@sum_(i=1)^n i^2 = (n(n+1)(2n+1))/6@@.

## Bilingual Code Blocks with Maple Mono CN

```rust
// Deterministic FNV-1a slug hash for per-article contour terrain
pub fn hash_slug(slug: &str) -> u32 {
    let mut h: u32 = 2166136261;
    for b in slug.bytes() {
        h ^= b as u32;
        h = h.wrapping_mul(16777619);
    }
    h % 9973 // 映射到稳定的地形种子
}
```

## Embedding Animatix & R2 Media

To embed an interactive `<amx-player>` scene, set `animatix = true` in frontmatter and call the `animatix` shortcode. For heavy screenshots or videos tracked under `media/` via Git LFS, use the `media` shortcode so local previews and `media.j4ger.dev` resolve automatically.

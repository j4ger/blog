# j4ger.dev

Personal technical blog built with **Zola**, deployed on Cloudflare, with Git LFS media synced to Cloudflare R2 (`media.j4ger.dev`).

## Local Authoring

```bash
# Enter Nix dev shell (or use direnv)
nix develop

# Pull Git LFS media locally if needed
just lfs-pull

# Start live preview with drafts & local media symlink
just dev

# Create a new writing post or quick note
just new-writing my-post-slug
just new-note my-quick-til
```

## One-Time Setup Checklist

### 1. Cloudflare R2 Media Sync (GitHub Actions)
1. Create an R2 bucket (e.g. `j4ger-blog-media`) and attach custom domain `media.j4ger.dev`.
2. Create an R2 API token with **Object Read & Write** for that bucket.
3. Add these repository secrets in **GitHub → Settings → Secrets and variables → Actions**:
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_BUCKET`

### 2. Giscus Comments (GitHub Discussions)
1. Enable **Discussions** in `j4ger/blog` repository settings and install the [Giscus GitHub App](https://github.com/apps/giscus).
2. Visit [giscus.app](https://giscus.app/), enter `j4ger/blog`, and copy `data-repo-id` and `data-category-id`.
3. Paste them into `[extra.giscus]` in `zola.toml` and set `enabled = true`.

### 3. Self-Hosting Fonts on R2 (Optional)
All font imports live in `static/css/fonts.css`. To switch from public CDNs to self-hosted subsetted fonts on `media.j4ger.dev/fonts/`, run `cn-font-split` on your `.ttf`/`.otf` files, upload the output to R2 with `Cache-Control: public, max-age=31536000, immutable`, and update `static/css/fonts.css`.

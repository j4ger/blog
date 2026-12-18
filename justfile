# Local authoring & R2 media helper tasks for j4ger.dev

set shell := ["bash", "-euo", "pipefail", "-c"]

# Start live preview server with drafts enabled and local media symlinked
dev:
    @ln -sfn ../media static/_media
    zola serve --drafts

# Validate links, templates, and build output
check:
    zola check
    zola build

# Pull Git LFS tracked media locally (since .lfsconfig excludes by default for CI)
lfs-pull:
    git lfs pull -I "media/**"

# Scaffold a new writing entry: `just new-writing my-slug`
new-writing slug:
    #!/usr/bin/env bash
    set -euo pipefail
    date_str=$(date +%Y-%m-%d)
    dir="content/writing/{{slug}}"
    mkdir -p "$dir" "media/$(date +%Y)/{{slug}}"
    cat <<POST > "$dir/index.md"
    +++
    title = "{{slug}}"
    date = ${date_str}
    draft = true
    description = ""

    [extra]
    kind = "Deep Dive" # "Deep Dive" | "Project Log" | "Work Note"
    math = false
    animatix = false
    +++

    Start writing here...
    POST
    echo "Created $dir/index.md and media/$(date +%Y)/{{slug}}/"

# Scaffold a quick work note / TIL: `just new-note my-slug`
new-note slug:
    #!/usr/bin/env bash
    set -euo pipefail
    date_str=$(date +%Y-%m-%d)
    file="content/notes/${date_str}-{{slug}}.md"
    cat <<POST > "$file"
    +++
    title = "{{slug}}"
    date = ${date_str}
    draft = true
    description = ""

    [extra]
    kind = "Work Note"
    math = false
    animatix = false
    +++

    Quick technical note...
    POST
    echo "Created $file"

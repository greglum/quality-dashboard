# quality-dashboard

A Claude Code mod that shows your project's quality scores in a pane beside the chat, one row per
dimension and one column per round.

![The Quality ratings pane: the latest score for each of eight dimensions, then a table of the Base, R1 and R2 rounds](docs/images/pane-wide.png)

*Every image in this README is a render of the mod's layout code (`hooks/layout.ts`) with made-up
scores, drawn by `scripts/render-visuals.mjs`. None is a screenshot of a live session.*

## Why it exists

If you improve a codebase in rounds (score it, fix things, score it again), the scores pile up in
JSON files, and comparing them means opening each file. This mod reads them for you and keeps the
latest scores and the history on screen while you work.

## Requirements

Claude Code 2.1.287 or later in the terminal, or 2.1.286 or later in the Desktop app. Older versions do not
load mods. Check with `claude --version`.

## Quick start

### 1. Try it for one session

Clone the repository next to your project, then start Claude Code in your project with the mod loaded:

```sh
git clone https://github.com/greglum/quality-dashboard.git
cd your-project
claude --plugin-dir ../quality-dashboard
```

### 2. Give it something to read

Create a folder under `docs/quality/` with a `rounds.json` and one score file. From your project
folder:

```sh
mkdir -p docs/quality/2026-11
cat > docs/quality/2026-11/rounds.json <<'JSON'
{ "rounds": [{ "label": "Base", "score": "base-score.json" }] }
JSON
cat > docs/quality/2026-11/base-score.json <<'JSON'
{
  "dimensions": [
    { "id": "functional", "score": 9.6, "target_met": true, "critical_blockers": [] },
    { "id": "security", "score": 6.0, "target_met": false, "critical_blockers": ["no input checks"] },
    { "id": "tests", "score": 8.2, "target_met": false, "critical_blockers": [] }
  ]
}
JSON
```

### 3. Open the pane

At the Claude Code prompt, run:

```text
/quality-dashboard
```

The command replies with the folder it read, such as `Reading docs/quality/2026-11 (1 round).`,
and the "Quality ratings" pane opens. Dimensions you left out show as `n/a ?`.

### 4. Install it for every session

To keep it, install it from this repository's marketplace. At the Claude Code prompt:

```text
/plugin install quality-dashboard --marketplace greglum/quality-dashboard
```

Or from your shell, in two steps:

```sh
claude plugin marketplace add greglum/quality-dashboard
claude plugin install quality-dashboard@greglum-claude-mods
```

## What you see

The top of the pane names the latest round and how many of the eight dimensions meet the 9.5
target, then the folder it read. Below that is each dimension's latest score. Once there are two
or more rounds, a "By round" table shows every round from the baseline on.

Each score carries a text mark, so you can read the pane without relying on color:

| Mark | Meaning |
|---|---|
| `✓` | Meets the 9.5 target (the score file says `"target_met": true`) |
| `·` | Below the target |
| `!` | Below the target and has at least one critical blocker |
| `?` | Not scored: the dimension is missing or its score is not a number (shown as `n/a`) |

When the pane is narrow, the table keeps the baseline and as many of the newest rounds as fit, so
the first and latest columns stay visible:

<img src="docs/images/pane-narrow.png" width="300" alt="The same pane at 28 columns: the table shows only the Base and R2 columns, and the legend wraps onto two lines">

*Rendered from `hooks/layout.ts` at 28 columns.*

The pane checks the files every 10 seconds, so it updates when you add a round:

![The pane updating as rounds are added: Base alone, then Base and R1, then Base, R1 and R2](docs/images/pane-rounds.gif)

*Three frames rendered from `hooks/layout.ts`, one per round count.*

## Data format

The mod reads the newest folder under `docs/quality/` in the session's working directory. "Newest"
means the folder name that sorts last, so date names such as `2026-10` and `2026-11` work well.

`rounds.json` lists the rounds in order, baseline first. Each `score` is a file name in the same
folder:

```json
{
  "rounds": [
    { "label": "Base", "score": "base-score.json" },
    { "label": "R1", "score": "r1-score.json" }
  ]
}
```

A score file holds one entry per dimension:

```json
{
  "dimensions": [
    { "id": "functional", "score": 9.6, "target_met": true, "critical_blockers": [] },
    { "id": "reliability", "score": 8.8, "target_met": false, "critical_blockers": [] },
    { "id": "security", "score": 7.0, "target_met": false, "critical_blockers": ["secrets in logs"] },
    { "id": "maintainability", "score": 9.5, "target_met": true, "critical_blockers": [] },
    { "id": "tests", "score": 8.2, "target_met": false, "critical_blockers": [] },
    { "id": "accessibility", "score": null, "target_met": false, "critical_blockers": [] },
    { "id": "performance", "score": 9.7, "target_met": true, "critical_blockers": [] },
    { "id": "reproducibility", "score": 9.0, "target_met": false, "critical_blockers": [] }
  ]
}
```

What each field does:

- `id`: one of `functional`, `reliability`, `security`, `maintainability`, `tests`,
  `accessibility`, `performance`, `reproducibility`. Other ids are ignored.
- `score`: a number, shown with one decimal. Anything else shows as `n/a`.
- `target_met`: `true` shows `✓`. The pane does not compare the score with 9.5 itself; it trusts
  this field.
- `critical_blockers`: a list. Only its length matters; one or more entries turns `·` into `!`.

The mod ignores other fields. A round with no `label` takes the name `R1`, `R2` and so on from its
position.

## Configuration

None. The folder (`docs/quality/`), the eight dimensions, the 9.5 target and the 10-second refresh
are set in the code.

## Troubleshooting

When something is wrong, the pane and the command show one plain line instead of the scores.
`<folder>` below stands for the folder it picked, such as `docs/quality/2026-11`.

| Message | What to do |
|---|---|
| `No docs/quality folder in this project. See README.` | Start Claude Code from your project's root, or create `docs/quality/`. |
| `docs/quality holds no folder. See README.` | Add a folder inside it, such as `docs/quality/2026-11`. |
| `<folder>/rounds.json is missing. See README.` | The newest folder has no `rounds.json`. Add one, or check that an empty or unrelated folder does not sort last. |
| `<folder>/rounds.json is not valid JSON with a "rounds" list.` | Fix the JSON. The top level must be an object with a `rounds` array. |
| `<folder>/rounds.json lists no rounds yet.` | Add at least one round. |
| `Round 2 in <folder>/rounds.json needs a plain score file name.` | `score` must be a file name in the same folder, without `/`, `\` or `..`. |
| `<folder>/r1-score.json is missing.` | Create the file, or fix its name in `rounds.json`. |
| `<folder>/r1-score.json is not valid JSON with a "dimensions" list.` | Fix the JSON. The top level must be an object with a `dimensions` array. |
| `Reading…` | The first read has not finished. If it stays, run `/quality-dashboard` again. |

If `/quality-dashboard` is not a known command, the mod did not load. Check that `claude --version`
is 2.1.287 or later, check `/plugin` for `quality-dashboard`, or start the session again with
`--plugin-dir`.

## Limits

- It reads only the newest folder.
- The dimension names and the 9.5 target are set in the code.
- The pane shows in the terminal, the Desktop app and the VS Code extension, not in `claude -p`.
- Round labels are cut to five characters in the table and 32 everywhere else.
- One bad or missing file hides the whole pane until you fix it.
- It reads files only. It changes no project files, starts no processes and makes no network
  requests. It keeps its last reading in its own plugin state.

## How it works

On `session.start` the mod registers the `/quality-dashboard` command, reads the files once, and
sets a clock to read them again every 10 seconds; it stores the result only when it changed. On
`command.run` it reads again and opens the pane. On `ui.render` it draws the stored result with
the line layout in `hooks/layout.ts`, sized to the pane's width. The parsing lives in
`hooks/parse.ts`; the hooks are in `hooks/register.tsx`.

## How it was built

I wrote it with Claude in Claude Code as a mod: hooks that answer engine events and draw with the
built-in UI components, tested against a mock engine. For each version, reviewers who had not
written the code scored it against a short rubric, and I checked the pane in a live session before
release.

## Development

Claude Code writes the type definitions for the `claude-code` module to `.claude-plugin/types/`
when it loads the mod. Git ignores that folder. Load the mod once to create them:

```sh
claude --plugin-dir .
```

Then, from the repository root:

```sh
claude plugin validate --strict .   # manifest and marketplace checks
claude plugin test                  # tests in tests/
npx -p typescript tsc -p .          # type check
```

To redraw the README images after changing `hooks/layout.ts` (needs Node 22.18 or later, a Chrome
or Chromium binary, and ImageMagick):

```sh
CHROME_PATH=/path/to/chrome node scripts/render-visuals.mjs
```

## License

MIT. See [LICENSE](LICENSE).

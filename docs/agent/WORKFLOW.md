# Working on KuraCode

| Command | What it does |
| :--- | :--- |
| `pnpm sync` | Gets the newest state from GitHub and shows what is new on either side |
| `pnpm verify:fast` | Types, lint, unit tests and both extension builds, in about two minutes. The hook before a push runs it |
| `pnpm verify` | Everything the checks on GitHub do, with the browser tests |
| `pnpm finish` | `verify`, then pushes what is committed |
| `pnpm ship "feat(area): what changed"` | Starts from a clean build, runs `verify`, packages, commits and pushes |
| `pnpm recover` | After a crash: looks for damage in the repository and repairs what it safely can |
| `pnpm doctor` | Checks this computer: Node, pnpm, hooks, builds |
| `pnpm bump` | Prepares a release: [../RELEASING.md](../RELEASING.md) |

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/); a hook checks them.

## Two computers

- Start with `pnpm sync`, stop with `pnpm finish` or `pnpm ship`. Don't work on the same thing on both at once.
- A new copy of the repository needs `scripts/git-identity.sh`, so that commits come from GeniousSonu.
- Settings in `.env.local` stay on their computer. The live ones are on Vercel ([../setup/vercel.md](../setup/vercel.md)).
- On Windows run `git config --global core.longpaths true` once, keep the folder out of OneDrive, Dropbox and the like, and use `powershell -ExecutionPolicy Bypass -File scripts/verify.ps1` instead of `pnpm verify`.

## A change that needs its own branch

`git switch -c feat/name`, commit, then `bash scripts/create-pr.sh "feat: what it does" "Why"`. It opens a pull request that is merged by itself when all checks pass.

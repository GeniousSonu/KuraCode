# Releasing

The site (with the web app) and the API go live with every push to `main`. This page is about the extension: people install it as a file, so it has versions.

## Steps

1. Write down what changed: technical notes under `## [Unreleased]` in `CHANGELOG.md`, and what people will notice in `docs/WHATS_NEW.md`. The second text becomes the release page on GitHub and the "What's new" page.
2. Run `pnpm bump minor` (or `patch`, `major`, or a version like `1.2.3`). It sets the version everywhere, dates the changelog, rebuilds what carries the version, and writes the checksums of the new files into `packages/home/src/data/SHA256SUMS.txt` for the download pages.
3. Commit, tag, and push the tag first:

   ```bash
   git commit -am "chore(release): 0.10.0"
   ```

   ```bash
   git tag v0.10.0
   ```

   ```bash
   git push origin v0.10.0
   ```

4. GitHub runs every test, builds the files again, compares them with the checksums from step 2 and publishes them. Follow it under *Actions*.
5. When the release is there, push the rest:

   ```bash
   git push origin main
   ```

   Now the site, the API and the download pages show the new version. Pushing `main` first would offer a download that doesn't exist yet.

If step 4 fails before the release appears, nothing was published. Fix it, run `pnpm bump 0.10.0` again so the checksums match, and commit. Then remove the tag on GitHub and here (`git push origin :v0.10.0`, `git tag -d v0.10.0`) and repeat from the tag.

A fix for people who can't wait is the same five steps with `pnpm bump patch`. If `main` holds something unfinished, start a branch at the last tag instead (`git switch -c fix/0.10.1 v0.10.0`) and merge it into `main` after the release.

## What a release contains

| File | For |
| :--- | :--- |
| `kuracode-chrome-<version>.zip`, `kuracode-edge-<version>.zip`, `kuracode-firefox-<version>.zip` | Installing by hand, and the stores |
| `kuracode-source-<version>.zip` | Mozilla's reviewers |
| `kuracode-sbom-<version>.json` | The packages inside the extension (CycloneDX) |
| `SHA256SUMS.txt` | Checking the files |

`pnpm package` builds the same files into `release/` at any time, and `pnpm test:smoke-release` unpacks them and uses them in a browser. The same code gives the same bytes on every machine, which is why the checksums can be committed before GitHub has built anything. `scripts/verify-release-contents.ts` stops a package that holds a file it shouldn't.

## Stores

When a store has credentials, the release sends the files there as well. Without them it says so and goes on. Setting that up, and the first submission by hand: [setup/10-stores.md](setup/10-stores.md).

## Stopping and taking back

- **Stop all releases:** set the variable `RELEASE_FROZEN` to `true` under *Settings → Secrets and variables → Actions → Variables*. A tag then builds nothing.
- **A bad version is out:** release a fixed one. Until then, `git revert` the release commit and push `main`: the download pages go back to the version before, whose files are still there.
- **In a store:** Chrome can stop a staged rollout; a finished one needs a new version. Edge can go back to an earlier submission in Partner Center. Mozilla's Developer Hub can disable a version, and people get the one before.

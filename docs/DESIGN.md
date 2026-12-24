# Design

How KuraCode looks and behaves, for anyone who changes it. The app's values are in `packages/ui/src/styles.css`. The site at kuracode.wefik.world has its own look, described below; its styles are in `packages/home/src/styles/global.css`. The mark and its files are described in [BRAND.md](BRAND.md).

## Ideas

- **Code is the only thing with color.** Everything around it is tone and hairlines. Emerald marks the brand, what is selected and what is live. Gold marks the one main action on a screen, usually *Copy*.
- **The snippet is the point.** Lists are dense, chrome is thin, and nothing decorates.
- **It answers at once.** Everything happens on the device first, so there are no spinners for edits, only for things that need the server.
- **The keyboard is a first-class way in**, and every key is listed under `?`.

## One interface, three layouts

The web app, the popup, the side panel and the full tab are the same components.

| Width | Layout |
| :--- | :--- |
| from 1080 px | sidebar, list and snippet |
| 720 to 1079 px | list and snippet; workspaces, filters and settings move into menus |
| below 720 px, and always in the popup | one column; a snippet slides over the list |

Touch screens get targets of at least 44 px and inputs of 16 px, so phones don't zoom in.

## Building blocks

- **Type**: Inter for the interface, JetBrains Mono for code. Both ship with the product.
- **Themes**: dark, light, or as the system says. Text and highlighted code keep a contrast of at least 4.5 to 1 in both.
- **Rows** show the title, the line of code that matters for the current search, the language with its dot, and the site.
- **Dialogs** are native `<dialog>` elements. They trap focus, close with Escape, and give focus back to where it came from. On phones they come up from the bottom.
- **Messages** appear once, at the bottom, and are announced to screen readers. Anything that removes something offers *Undo*.
- **Motion** is short and only shows where something went. With reduced motion there is none.
- **States** exist for: nothing yet, nothing found, empty trash, offline, syncing, sign-in ended, plan ended, view only, storage full.

## Words

- Say what happened and what to do next. "This browser is out of storage, so the last change couldn't be saved. Export your snippets or free up space."
- Use the words people use: snippet, tag, workspace, link. No internal names.
- Never promise more than the code does. The credential check is a safety net, not a guarantee.
- Buttons say what they do: *Copy*, *Create link*, *Remove*.

## The site

`packages/home` has a look of its own. The app keeps the one described above.

- **Colors**: solid emerald `#0be088` as the main color, ink `#05140d` for text, mist `#e2f7ec` for backgrounds.
- **Type**: Hubot Sans (variable, `@fontsource-variable/hubot-sans`) for headings and body, with the digits replaced by those of Mona Sans (`src/assets/fonts/kura-digits.woff2`) because Hubot's zero is struck through. JetBrains Mono for code.
- **Motion**: GSAP and Lenis. No motion with `prefers-reduced-motion`.
- The brackets with a diamond between them, taken from the mark, are a visual thread through the page.
- The demos run the product's own code: clean-up, detection, credential check and search. The build stops when the page would say something they don't do.

## Trying it

`pnpm --filter @kuracode/ui dev` shows the interface with sample snippets. `?surface=popup|sidepanel`, `&theme=light` and `&state=empty|signedout|syncing|offline|expired|paused` show the other faces.

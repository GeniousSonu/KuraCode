# Try it

With the extension installed, point at a code block below and press **Save**. Or select some code and press `Ctrl+Shift+S` (`⌘⇧S` on a Mac). Nothing on this page is special: it works the same on any site.

## Plain code

```javascript
// Runs fn once, ms after the last call.
export function debounce(fn, ms = 200) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}
```

## With line numbers

They are gone from what you save. The indentation stays.

```python
1  def fibonacci(n: int) -> int:
2      a, b = 0, 1
3      for _ in range(n):
4          a, b = b, a + b
5      return a
```

## From a terminal

The `$` goes, so you can paste the commands as they are.

```bash
$ docker compose up -d
$ docker compose logs --follow api
```

## A credential

This key is made up. Save it and look at the snippet: it is marked *Kept on this device* and never uploaded.

```bash
export GITHUB_TOKEN=MADE_UP_TOKEN
```

# Page

React components, one folder per panel. SPEC section 9 describes the page, and section 12 says who owns which panel. Only Member A edits `App.tsx`.

## What every panel uses

- **Language:** put the panel's texts next to it with `texts(urdu, english)` and read them with `useTexts(TEXTS)`. Leaving one out is a type error. Example: `tokens/TokensPanel.tsx`.
- **Tracing:** `useTrace()` gives the `trace` to highlight and a `select` function to call when the user picks something. `src/compiler/trace/types.ts` says which part of a trace belongs to which panel.
- **Long lists:** wrap rows in `LongList`. It draws 500 at a time, highlights traced rows and jumps to them. Spread `mark` on each row, and put the part to click in `<Pick pick={pick}>`. Headings between the rows are rows too, with null from `selectionOf`. Lists side by side each go in a `<div className="scroll-box">`.
- **Styles:** a panel's own styles go in a `.css` file in its folder, which the panel imports. `styles.css` is for the whole page.
- **Editor:** only `editor/openMonaco.ts` may import Monaco, because it loads after the page. Monaco cannot read CSS variables, so `editor/themes.ts` has copies of some colours in `styles.css`, and a test compares them.
- **Tests:** each panel has its tests in its own folder.

## Testing how a panel shows a trace

```tsx
<TraceContext value={{ trace: REMOVED_LINE, select }}>
  <YourPanel ... />
</TraceContext>
```

`tests/support/sampleTraces.ts` has the traces and the program they belong to.

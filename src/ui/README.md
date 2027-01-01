# Page

React components, one folder per panel. SPEC section 9 describes the page, and section 12 says who owns which panel. Only Member A edits `App.tsx`.

## What every panel uses

- **Language:** put the panel's texts next to it with `texts(urdu, english)` and read them with `useTexts(TEXTS)`. Leaving one out is a type error. Example: `tokens/TokensPanel.tsx`.
- **Tracing:** `useTrace()` gives the `trace` to highlight and a `select` function to call when the user picks something. `src/compiler/trace/types.ts` says which part of a trace belongs to which panel.
- **Long lists:** wrap rows in `LongList`. It draws 500 at a time, highlights traced rows and jumps to them. Spread `mark` on each row.

## Testing a panel before `link` is ready

```tsx
<TraceContext value={{ trace: REMOVED_LINE, select }}>
  <YourPanel ... />
</TraceContext>
```

`tests/support/sampleTraces.ts` has the traces and the program they belong to.

# Program tests

Each test is a `name.jugnu` file with its expected result (SPEC section 11):

| Files | Meaning |
|---|---|
| `name.out` | the program runs and prints exactly this |
| `name.err` | the program fails with exactly these errors and prints nothing |
| both | the program prints `name.out`, then stops with the runtime error in `name.err` |

A `.err` file has one `CODE LINE` pair per line, sorted by position in the source:

```
E301 5
E303 8
```

Do not list warnings here. Test them in unit tests.

`npm test` checks that every file in this folder follows these rules.

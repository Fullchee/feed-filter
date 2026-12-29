# Checks

Run both before each push. CI runs the same ones on `main`, after the push.

1. `bun run check`: format, lint and types.
2. `bun test --coverage`: every test.

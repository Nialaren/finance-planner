---
applyTo: "**/*.tsx"
---

# TSX Component Rules

- Define React components using this pattern:
  - `const ComponentName: React.FC<Props> = ({ ... }) => { ... };`
- Export components after declaration:
  - `export default ComponentName;`
- Keep exactly one React component per `.tsx` file; extract child components into their own files.
- Avoid function declaration style for React components in `.tsx` files.
- Allow only single-level ternary expressions.
- Do not use nested ternary operators; use `if / else if / else` for multi-branch logic.

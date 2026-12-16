---
applyTo: "**/*.{tsx,jsx}"
---

# Classname Formatting Rules

- Use `clsx` for composed `className` values.
- Prefer calling `clsx(...)` directly in JSX at the `className` prop.
- Avoid intermediate variables that only hold classname combinations.
- Avoid separate constants that only hold a single static base classname string when it is used once.
- Place the `className` prop first on JSX elements when practical.
- Use a plain string for `className` when no composition/condition is needed.

## Correct Template

```tsx
import clsx from 'clsx';

const Example: React.FC<{ className?: string; isActive: boolean }> = ({
	className,
	isActive,
}) => {
	return (
		<input
			className={clsx(
				'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-500',
				isActive && 'border-emerald-500',
				className,
			)}
			type="text"
		/>
	);
};
```

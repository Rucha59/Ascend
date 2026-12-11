export default function StatusLabel({ children, tone = "text-muted" }) {
  return (
    <span
      className="shrink-0 rounded-md px-2 py-0.5 text-xs font-medium"
      style={{ background: "var(--surface-2)", color: `var(--${tone})` }}
    >
      {children}
    </span>
  );
}

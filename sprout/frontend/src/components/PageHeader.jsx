export default function PageHeader({ title, description }) {
  return (
    <header>
      <h1 className="font-display text-2xl font-bold leading-tight" style={{ color: "var(--text)" }}>
        {title}
      </h1>
      {description && (
        <p className="mt-1 text-sm leading-relaxed" style={{ color: "var(--text-muted)" }}>
          {description}
        </p>
      )}
    </header>
  );
}

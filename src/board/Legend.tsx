const ITEMS: { label: string; stroke: string; dash?: string }[] = [
  { label: "Suspicious", stroke: "var(--risk)" },
  { label: "Transfer", stroke: "var(--silver)" },
  { label: "Claim", stroke: "var(--silver)", dash: "4 4" },
  { label: "Guess", stroke: "var(--silver)", dash: "1 4" },
];

export default function Legend() {
  return (
    <ul
      aria-label="Legend"
      style={{
        position: "absolute",
        left: 16,
        bottom: 16,
        zIndex: 5,
        display: "flex",
        gap: 16,
        alignItems: "center",
        margin: 0,
        padding: "6px 10px",
        listStyle: "none",
        background: "#fff",
        border: "1px solid var(--line)",
        borderRadius: "var(--r-control, 6px)",
        color: "var(--text-2)",
        fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
        fontSize: 12,
        lineHeight: "16px",
        pointerEvents: "none",
      }}
    >
      {ITEMS.map((item) => (
        <li key={item.label} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <svg width="18" height="8" aria-hidden="true" focusable="false">
            <line
              x1="0"
              y1="4"
              x2="18"
              y2="4"
              stroke={item.stroke}
              strokeWidth="2"
              strokeDasharray={item.dash}
              strokeLinecap={item.dash === "1 4" ? "round" : "butt"}
            />
          </svg>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

"use client";

export default function AddTrigger({
  label,
  onClick,
  icon = "+",
  className = "",
  inset = false,
  compact = false,
  type = "button",
  disabled = false,
}) {
  const classes = ["add-trigger", inset ? "add-trigger--inset" : "", compact ? "add-trigger--compact" : "", className]
    .filter(Boolean)
    .join(" ");

  return (
    <button disabled={disabled} type={type} className={classes} onClick={onClick}>
      <span className="add-trigger-icon">{icon}</span>
      <span className="add-trigger-label">{label}</span>
    </button>
  );
}

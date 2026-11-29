import { Children } from "react";
import "../styles/kpi-cards.css";

// The one KPI card design used on every page (from Planting Reports). `tone` only colors the value.
export function KpiGrid({ label, className = "", children }) {
  return (
    <section className={`kpi-grid ${className}`.trim()} aria-label={label} data-count={Children.toArray(children).length}>
      {children}
    </section>
  );
}

// `text` is for values that are words or dates instead of a figure. With `onClick` the card is a button.
// A zero or missing value never takes an attention color.
const isEmptyValue = (value) => value === null || value === undefined || value === "" || value === "—" || Number(value) === 0;

export default function KpiCard({ title, value, description, tone = "total", text = false, onClick, ...rest }) {
  const Tag = onClick ? "button" : "div";
  const shownTone = isEmptyValue(value) ? "total" : tone;
  return (
    <Tag className={`kpi-card kpi-tone-${shownTone}`} {...(onClick ? { type: "button", onClick } : {})} {...rest}>
      <span className="kpi-card-title">{title}</span>
      <strong className={`kpi-card-value${text ? " is-text" : ""}`}>{value}</strong>
      {description && <span className="kpi-card-description">{description}</span>}
    </Tag>
  );
}

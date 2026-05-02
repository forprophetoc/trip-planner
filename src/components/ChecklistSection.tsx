"use client";

import { useState } from "react";
import { ChecklistSection as SectionType, ChecklistItem } from "@/lib/checklistData";

interface ChecklistSectionProps {
  section: SectionType;
  onToggle: (itemId: string) => void;
  onEditLabel: (itemId: string, label: string) => void;
}

export default function ChecklistSectionCard({ section, onToggle, onEditLabel }: ChecklistSectionProps) {
  const [expanded, setExpanded] = useState(true);

  const checkedCount = section.items.filter((i) => i.checked).length;
  const totalCount = section.items.length;
  const allDone = checkedCount === totalCount && totalCount > 0;
  const progress = totalCount > 0 ? (checkedCount / totalCount) * 100 : 0;

  return (
    <div className="bg-card-bg rounded-2xl shadow-sm border border-border overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-5 py-4 text-left active:bg-gray-50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className="text-2xl">{section.emoji}</span>
          <div>
            <h3 className="text-lg font-semibold">{section.title}</h3>
            <p className="text-sm text-muted">
              {checkedCount}/{totalCount} complete
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {allDone && <span className="text-success text-xl">✓</span>}
          <span className={`text-xl text-muted transition-transform ${expanded ? "rotate-180" : ""}`}>
            ▾
          </span>
        </div>
      </button>

      {/* Progress bar */}
      <div className="mx-5 h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{
            width: `${progress}%`,
            backgroundColor: allDone ? "var(--success)" : "var(--primary)",
          }}
        />
      </div>

      {expanded && (
        <div className="px-2 py-2">
          {section.items.map((item) => (
            <ChecklistRow
              key={item.id}
              item={item}
              onToggle={() => onToggle(item.id)}
              onEditLabel={(label) => onEditLabel(item.id, label)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ChecklistRow({
  item,
  onToggle,
  onEditLabel,
}: {
  item: ChecklistItem;
  onToggle: () => void;
  onEditLabel: (label: string) => void;
}) {
  if (item.editable) {
    return (
      <div className="flex items-center gap-3 px-3 py-3 rounded-xl">
        <button
          onClick={onToggle}
          className="w-7 h-7 flex-shrink-0 rounded-lg border-2 flex items-center justify-center transition-all"
          style={{
            borderColor: item.checked ? "var(--success)" : "var(--border)",
            backgroundColor: item.checked ? "var(--success)" : "transparent",
          }}
        >
          {item.checked && <span className="text-white text-sm font-bold">✓</span>}
        </button>
        <input
          type="text"
          value={item.label}
          onChange={(e) => onEditLabel(e.target.value)}
          placeholder="Add custom item..."
          className="flex-1 text-base bg-transparent border-b border-border focus:border-primary focus:outline-none py-1 placeholder:text-gray-300"
        />
      </div>
    );
  }

  return (
    <button
      onClick={onToggle}
      className="w-full flex items-center gap-3 px-3 py-3 rounded-xl active:bg-gray-50 transition-colors text-left"
    >
      <div
        className="w-7 h-7 flex-shrink-0 rounded-lg border-2 flex items-center justify-center transition-all"
        style={{
          borderColor: item.checked ? "var(--success)" : "var(--border)",
          backgroundColor: item.checked ? "var(--success)" : "transparent",
        }}
      >
        {item.checked && <span className="text-white text-sm font-bold">✓</span>}
      </div>
      <span
        className={`text-base transition-all ${
          item.checked ? "line-through text-muted" : ""
        }`}
      >
        {item.label}
      </span>
    </button>
  );
}

"use client";

import { useState } from "react";
import Image from "next/image";
import { ChecklistSection as SectionType, ChecklistItem } from "@/lib/checklistData";

interface ChecklistSectionProps {
  section: SectionType;
  onToggle: (itemId: string) => void;
  onEditLabel: (itemId: string, label: string) => void;
}

const SECTION_IMAGES: Record<string, { src: string; alt: string }> = {
  "rv-pretrip": { src: "/images/cougar-26rbs.jpg", alt: "2023 Cougar 26RBS" },
  "boat": { src: "/images/boat-real.jpg", alt: "Sea Pro boat" },
};

export default function ChecklistSectionCard({ section, onToggle, onEditLabel }: ChecklistSectionProps) {
  const [expanded, setExpanded] = useState(true);

  const checkedCount = section.items.filter((i) => i.checked).length;
  const totalCount = section.items.length;
  const allDone = checkedCount === totalCount && totalCount > 0;
  const progress = totalCount > 0 ? (checkedCount / totalCount) * 100 : 0;

  const sectionImage = SECTION_IMAGES[section.id];

  return (
    <div className={`bg-card-bg rounded-2xl shadow-sm border overflow-hidden transition-all ${allDone ? "border-success/30" : "border-border"}`}>
      {/* Section banner image */}
      {sectionImage && (
        <div className="relative h-28 overflow-hidden">
          <Image
            src={sectionImage.src}
            alt={sectionImage.alt}
            fill
            className="object-cover"
            sizes="(max-width: 640px) 100vw, 600px"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/40" />
        </div>
      )}

      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-5 py-4.5 text-left active:bg-warm-tan/50 transition-colors"
      >
        <div className="flex items-center gap-3.5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-2xl ${allDone ? "bg-success/10" : "bg-warm-tan"}`}>
            {allDone ? "✅" : section.emoji}
          </div>
          <div>
            <h3 className="text-lg font-bold">{section.title}</h3>
            <p className="text-sm text-muted font-medium">
              {checkedCount} of {totalCount} complete
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            className={`text-muted transition-transform duration-250 ${expanded ? "rotate-180" : ""}`}
          >
            <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </div>
      </button>

      {/* Progress bar */}
      <div className="mx-5 h-2 bg-warm-tan rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{
            width: `${progress}%`,
            backgroundColor: allDone ? "var(--success)" : "var(--primary)",
          }}
        />
      </div>

      <div className={`section-content ${expanded ? "expanded" : ""}`}>
        <div>
          <div className="px-3 py-2 pb-3">
            {section.items.map((item, index) => (
              <ChecklistRow
                key={item.id}
                item={item}
                index={index + 1}
                onToggle={() => onToggle(item.id)}
                onEditLabel={(label) => onEditLabel(item.id, label)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ChecklistRow({
  item,
  index,
  onToggle,
  onEditLabel,
}: {
  item: ChecklistItem;
  index: number;
  onToggle: () => void;
  onEditLabel: (label: string) => void;
}) {
  const isCritical = item.critical;

  if (item.editable) {
    return (
      <div className="flex items-center gap-3.5 px-3 py-3.5 rounded-xl">
        <button
          onClick={onToggle}
          className="w-8 h-8 flex-shrink-0 rounded-lg border-2 flex items-center justify-center transition-all active:scale-90"
          style={{
            borderColor: item.checked ? "var(--success)" : "var(--border)",
            backgroundColor: item.checked ? "var(--success)" : "transparent",
          }}
        >
          {item.checked && (
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path d="M5 13l4 4L19 7" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          )}
        </button>
        <input
          type="text"
          value={item.label}
          onChange={(e) => onEditLabel(e.target.value)}
          placeholder="Add custom item..."
          className="flex-1 text-base bg-transparent border-b-2 border-border focus:border-primary focus:outline-none py-1.5 placeholder:text-muted/40 transition-colors"
        />
      </div>
    );
  }

  return (
    <button
      onClick={onToggle}
      className={`w-full flex items-center gap-3.5 px-3 py-3.5 rounded-xl active:bg-warm-tan/60 transition-colors text-left ${
        isCritical && !item.checked ? "bg-red-50/60" : ""
      }`}
    >
      <div
        className="w-8 h-8 flex-shrink-0 rounded-lg border-2 flex items-center justify-center transition-all"
        style={{
          borderColor: item.checked ? "var(--success)" : isCritical ? "var(--danger)" : "var(--border)",
          backgroundColor: item.checked ? "var(--success)" : "transparent",
        }}
      >
        {item.checked && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M5 13l4 4L19 7" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <span
          className={`text-base leading-snug transition-all ${
            item.checked ? "line-through text-muted" : ""
          } ${isCritical && !item.checked ? "font-bold text-danger" : ""}`}
        >
          {isCritical && !item.checked ? "⚠️ " : ""}{item.label}
        </span>
      </div>
      <span className="text-xs text-muted/50 font-medium flex-shrink-0">{index}</span>
    </button>
  );
}

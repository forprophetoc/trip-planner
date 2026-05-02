"use client";

import { useMemo, useState } from "react";
import { TripData } from "@/lib/storage";
import { getDefaultSections } from "@/lib/checklistData";
import ChecklistSectionCard from "@/components/ChecklistSection";

interface ChecklistScreenProps {
  trip: TripData;
  onUpdate: (trip: TripData) => void;
  onNewTrip: () => void;
  onHome: () => void;
}

export default function ChecklistScreen({ trip, onUpdate, onNewTrip, onHome }: ChecklistScreenProps) {
  const [showConfetti, setShowConfetti] = useState(false);

  const { totalChecked, totalItems, overallPercent } = useMemo(() => {
    let checked = 0;
    let total = 0;
    for (const section of trip.sections) {
      for (const item of section.items) {
        // Only count custom items that have a label
        if (item.editable && !item.label) continue;
        total++;
        if (item.checked) checked++;
      }
    }
    return {
      totalChecked: checked,
      totalItems: total,
      overallPercent: total > 0 ? Math.round((checked / total) * 100) : 0,
    };
  }, [trip.sections]);

  function handleToggle(sectionId: string, itemId: string) {
    const updated = {
      ...trip,
      sections: trip.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              items: s.items.map((i) =>
                i.id === itemId ? { ...i, checked: !i.checked } : i
              ),
            }
          : s
      ),
    };

    // Check if just completed
    let newChecked = 0;
    let newTotal = 0;
    for (const section of updated.sections) {
      for (const item of section.items) {
        if (item.editable && !item.label) continue;
        newTotal++;
        if (item.checked) newChecked++;
      }
    }
    if (newChecked === newTotal && newTotal > 0 && totalChecked !== totalItems) {
      updated.completedAt = new Date().toISOString();
      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 3000);
    }

    onUpdate(updated);
  }

  function handleEditLabel(sectionId: string, itemId: string, label: string) {
    const updated = {
      ...trip,
      sections: trip.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              items: s.items.map((i) =>
                i.id === itemId ? { ...i, label } : i
              ),
            }
          : s
      ),
    };
    onUpdate(updated);
  }

  function handleReset() {
    const updated = {
      ...trip,
      completedAt: undefined,
      sections: trip.sections.map((s) => ({
        ...s,
        items: s.items.map((i) => ({
          ...i,
          checked: false,
          ...(i.editable ? { label: "" } : {}),
        })),
      })),
    };
    onUpdate(updated);
  }

  const isComplete = overallPercent === 100;

  return (
    <div className="flex-1 flex flex-col pb-24">
      {/* Confetti overlay */}
      {showConfetti && <ConfettiOverlay />}

      {/* Header */}
      <div className="sticky top-0 z-10 bg-primary text-white px-5 py-4 shadow-md">
        <div className="flex items-center justify-between mb-1">
          <button onClick={onHome} className="text-white/80 font-medium">
            ← Home
          </button>
          <span className="text-sm font-medium opacity-80">
            {totalChecked}/{totalItems}
          </span>
        </div>
        <h1 className="text-xl font-bold">{trip.name}</h1>
        {trip.destination && (
          <p className="text-sm opacity-80 mt-0.5">📍 {trip.destination}</p>
        )}
        <p className="text-sm opacity-80">
          📅 {trip.departureDate}
          {trip.returnDate && ` → ${trip.returnDate}`}
        </p>

        {/* Overall progress */}
        <div className="mt-3">
          <div className="h-3 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${overallPercent}%`,
                backgroundColor: isComplete ? "var(--success)" : "#ffffff",
              }}
            />
          </div>
          <div className="flex justify-between mt-1">
            <span className="text-xs opacity-80">{overallPercent}% complete</span>
            {isComplete && (
              <span className="text-xs font-bold">🎉 Ready to Roll!</span>
            )}
          </div>
        </div>
      </div>

      {/* Sections */}
      <div className="px-4 py-4 space-y-4">
        {trip.sections.map((section) => (
          <ChecklistSectionCard
            key={section.id}
            section={section}
            onToggle={(itemId) => handleToggle(section.id, itemId)}
            onEditLabel={(itemId, label) => handleEditLabel(section.id, itemId, label)}
          />
        ))}
      </div>

      {/* Bottom action bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-card-bg border-t border-border px-4 py-3 flex gap-3 z-20 shadow-[0_-2px_10px_rgba(0,0,0,0.05)]">
        <button
          onClick={onHome}
          className="flex-1 py-3 px-4 bg-gray-100 text-foreground font-semibold rounded-xl active:scale-[0.98] transition-all text-sm"
        >
          Save & Home
        </button>
        <button
          onClick={handleReset}
          className="flex-1 py-3 px-4 bg-red-50 text-danger font-semibold rounded-xl active:scale-[0.98] transition-all text-sm"
        >
          Reset
        </button>
        <button
          onClick={onNewTrip}
          className="flex-1 py-3 px-4 bg-primary text-white font-semibold rounded-xl active:scale-[0.98] transition-all text-sm"
        >
          New Trip
        </button>
      </div>
    </div>
  );
}

function ConfettiOverlay() {
  const particles = Array.from({ length: 40 }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    delay: Math.random() * 0.5,
    color: ["#2563eb", "#16a34a", "#eab308", "#dc2626", "#8b5cf6"][i % 5],
    size: 6 + Math.random() * 6,
  }));

  return (
    <div className="fixed inset-0 z-50 pointer-events-none overflow-hidden">
      <style>{`
        @keyframes confetti-fall {
          0% { transform: translateY(-10vh) rotate(0deg); opacity: 1; }
          100% { transform: translateY(110vh) rotate(720deg); opacity: 0; }
        }
      `}</style>
      {particles.map((p) => (
        <div
          key={p.id}
          style={{
            position: "absolute",
            left: `${p.left}%`,
            top: 0,
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
            borderRadius: p.size > 9 ? "50%" : "2px",
            animation: `confetti-fall 2.5s ease-out ${p.delay}s forwards`,
          }}
        />
      ))}
    </div>
  );
}

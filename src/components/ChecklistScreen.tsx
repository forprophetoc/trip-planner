"use client";

import { useMemo, useState } from "react";
import { TripData } from "@/lib/storage";
import ChecklistSectionCard from "@/components/ChecklistSection";
import HitchAssistSection from "@/components/HitchAssistSection";

interface ChecklistScreenProps {
  trip: TripData;
  onUpdate: (trip: TripData) => void;
  onNewTrip: () => void;
  onHome: () => void;
}

function ProgressRing({ percent, size = 56 }: { percent: number; size?: number }) {
  const stroke = 5;
  const radius = (size - stroke) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (percent / 100) * circumference;
  const isComplete = percent === 100;

  return (
    <div className="relative inline-flex items-center justify-center flex-shrink-0">
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isComplete ? "#4ade80" : "#ffffff"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="progress-ring-circle"
        />
      </svg>
      <span className="absolute text-xs font-bold text-white">{percent}%</span>
    </div>
  );
}

export default function ChecklistScreen({ trip, onUpdate, onNewTrip, onHome }: ChecklistScreenProps) {
  const [showConfetti, setShowConfetti] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const { totalChecked, totalItems, overallPercent } = useMemo(() => {
    let checked = 0;
    let total = 0;
    for (const section of trip.sections) {
      for (const item of section.items) {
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
      setTimeout(() => setShowConfetti(false), 3500);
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
    setShowResetConfirm(false);
  }

  const isComplete = overallPercent === 100;

  return (
    <div className="flex-1 flex flex-col pb-28">
      {/* Confetti overlay */}
      {showConfetti && <ConfettiOverlay />}

      {/* Reset confirmation */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center px-6 backdrop-blur-sm">
          <div className="bg-card-bg rounded-2xl p-6 max-w-sm w-full shadow-xl">
            <h3 className="text-xl font-bold mb-2">Reset Checklist?</h3>
            <p className="text-muted mb-6">This will uncheck all items and clear custom tasks. This can&apos;t be undone.</p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 py-3 px-4 bg-warm-tan text-foreground font-semibold rounded-xl active:scale-[0.97] transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleReset}
                className="flex-1 py-3 px-4 bg-danger text-white font-semibold rounded-xl active:scale-[0.97] transition-all"
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="sticky top-0 z-10 bg-gradient-to-r from-[#5b7a3a] to-[#6d8f48] text-white px-5 pt-4 pb-5 shadow-md">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <button onClick={onHome} className="text-white/70 font-medium text-sm mb-2 active:text-white transition-colors">
              ← Home
            </button>
            <h1 className="text-xl font-bold truncate">{trip.name}</h1>
            <div className="flex flex-wrap gap-x-4 gap-y-0.5 mt-1">
              {trip.destination && (
                <p className="text-sm opacity-80">📍 {trip.destination}</p>
              )}
              <p className="text-sm opacity-80">
                📅 {trip.departureDate}
                {trip.returnDate && ` → ${trip.returnDate}`}
              </p>
            </div>
          </div>
          <div className="ml-3 mt-1">
            <ProgressRing percent={overallPercent} />
          </div>
        </div>

        {/* Overall progress bar */}
        <div className="mt-3">
          <div className="h-2.5 bg-white/15 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-500 ease-out"
              style={{
                width: `${overallPercent}%`,
                backgroundColor: isComplete ? "#4ade80" : "#ffffff",
              }}
            />
          </div>
          <div className="flex justify-between mt-1.5">
            <span className="text-xs opacity-70">
              {totalChecked} of {totalItems} items
            </span>
            {isComplete && (
              <span className="text-xs font-bold" style={{ animation: "celebrate-pulse 1s ease infinite" }}>
                🎉 Ready to Roll!
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Celebration banner */}
      {isComplete && (
        <div className="mx-4 mt-4 bg-success/10 border border-success/20 rounded-2xl p-4 text-center" style={{ animation: "celebrate-pulse 2s ease infinite" }}>
          <div className="text-3xl mb-1">🏁</div>
          <p className="text-lg font-bold text-success">All Clear — Ready to Roll!</p>
          <p className="text-sm text-muted mt-1">
            Completed {trip.completedAt ? new Date(trip.completedAt).toLocaleString() : "just now"}
          </p>
        </div>
      )}

      {/* Sections */}
      <div className="px-4 py-4 space-y-4">
        {trip.sections.map((section) =>
          section.id === "hitch-assist" ? (
            <HitchAssistSection
              key={section.id}
              section={section}
              onToggle={(itemId) => handleToggle(section.id, itemId)}
            />
          ) : (
            <ChecklistSectionCard
              key={section.id}
              section={section}
              onToggle={(itemId) => handleToggle(section.id, itemId)}
              onEditLabel={(itemId, label) => handleEditLabel(section.id, itemId, label)}
            />
          )
        )}
      </div>

      {/* Last saved timestamp */}
      <div className="px-4 pb-4 text-center">
        <p className="text-xs text-muted/60">
          Auto-saved &bull; {new Date().toLocaleTimeString()}
        </p>
      </div>

      {/* Bottom action bar */}
      <div className="fixed bottom-0 left-0 right-0 bg-card-bg/95 backdrop-blur-md border-t border-border px-4 py-3.5 flex gap-3 z-20 shadow-[0_-4px_20px_rgba(0,0,0,0.06)]">
        <button
          onClick={onHome}
          className="flex-1 py-3.5 px-4 bg-warm-tan text-foreground font-bold rounded-xl active:scale-[0.97] transition-all text-sm"
        >
          Save & Home
        </button>
        <button
          onClick={() => setShowResetConfirm(true)}
          className="flex-1 py-3.5 px-4 bg-red-50 text-danger font-bold rounded-xl active:scale-[0.97] transition-all text-sm border border-red-100"
        >
          Reset
        </button>
        <button
          onClick={onNewTrip}
          className="flex-1 py-3.5 px-4 bg-primary text-white font-bold rounded-xl active:scale-[0.97] transition-all text-sm shadow-sm"
        >
          New Trip
        </button>
      </div>
    </div>
  );
}

function ConfettiOverlay() {
  const particles = Array.from({ length: 50 }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    delay: Math.random() * 0.8,
    color: ["#5b7a3a", "#3d8b37", "#d4a24e", "#c0392b", "#8b5cf6", "#2563eb"][i % 6],
    size: 6 + Math.random() * 8,
    drift: (Math.random() - 0.5) * 40,
  }));

  return (
    <div className="fixed inset-0 z-50 pointer-events-none overflow-hidden">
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
            borderRadius: p.size > 10 ? "50%" : "2px",
            animation: `confetti-fall 3s ease-out ${p.delay}s forwards`,
          }}
        />
      ))}
    </div>
  );
}

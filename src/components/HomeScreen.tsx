"use client";

import Image from "next/image";
import { loadTrip } from "@/lib/storage";
import { useMemo } from "react";

interface HomeScreenProps {
  hasSavedTrip: boolean;
  onNewTrip: () => void;
  onContinue: () => void;
}

function ProgressRing({ percent }: { percent: number }) {
  const size = 72;
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (percent / 100) * circumference;
  const isComplete = percent === 100;

  return (
    <div className="relative inline-flex items-center justify-center">
      <svg width={size} height={size}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e6e2dc"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={isComplete ? "var(--success)" : "var(--primary)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="progress-ring-circle"
        />
      </svg>
      <span className="absolute text-sm font-bold" style={{ color: isComplete ? "var(--success)" : "var(--foreground)" }}>
        {percent}%
      </span>
    </div>
  );
}

export default function HomeScreen({ hasSavedTrip, onNewTrip, onContinue }: HomeScreenProps) {
  const savedInfo = useMemo(() => {
    if (!hasSavedTrip) return null;
    const trip = loadTrip();
    if (!trip) return null;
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
      name: trip.name,
      destination: trip.destination,
      departureDate: trip.departureDate,
      percent: total > 0 ? Math.round((checked / total) * 100) : 0,
      completedAt: trip.completedAt,
    };
  }, [hasSavedTrip]);

  return (
    <div className="flex-1 flex flex-col">
      {/* Hero Section with real RV image */}
      <div className="relative overflow-hidden">
        {/* RV photo background */}
        <div className="relative h-64 sm:h-72">
          <Image
            src="/images/cougar-26rbs.jpg"
            alt="2023 Cougar 26RBS Travel Trailer"
            fill
            className="object-cover"
            priority
            sizes="100vw"
          />
          {/* Gradient overlay for text readability */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/30 to-black/60" />

          {/* Hero text overlay */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-white px-6">
            <div className="inline-flex items-center justify-center w-14 h-14 bg-white/20 rounded-2xl mb-3 backdrop-blur-sm">
              <span className="text-2xl">🏕️</span>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-center drop-shadow-lg">
              Joe & Hilda
            </h1>
            <h2 className="text-lg font-medium opacity-95 mt-0.5 drop-shadow-md">
              Trip Planner
            </h2>
            <div className="mt-3 px-4 py-1.5 bg-white/15 rounded-full backdrop-blur-sm">
              <p className="text-sm font-medium">
                2023 Cougar 26RBS + Boat Companion
              </p>
            </div>
            <p className="text-xs opacity-75 mt-2 font-medium tracking-wide">
              Ready for the Road & Water
            </p>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 px-5 pt-6 pb-8 flex flex-col">
        {/* Saved trip card */}
        {hasSavedTrip && savedInfo && (
          <button
            onClick={onContinue}
            className="w-full max-w-sm mx-auto mb-5 bg-card-bg rounded-2xl shadow-sm border border-border p-5 text-left active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-4">
              <ProgressRing percent={savedInfo.percent} />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-primary uppercase tracking-wide mb-0.5">Continue Trip</p>
                <p className="text-lg font-bold truncate">{savedInfo.name}</p>
                {savedInfo.destination && (
                  <p className="text-sm text-muted truncate">📍 {savedInfo.destination}</p>
                )}
                <p className="text-sm text-muted">📅 {savedInfo.departureDate}</p>
              </div>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-muted flex-shrink-0">
                <path d="M9 5l7 7-7 7" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </div>
            {savedInfo.completedAt && (
              <div className="mt-3 pt-3 border-t border-border flex items-center gap-2">
                <span className="text-success text-sm font-semibold">Ready to Roll!</span>
                <span className="text-xs text-muted">
                  Completed {new Date(savedInfo.completedAt).toLocaleDateString()}
                </span>
              </div>
            )}
          </button>
        )}

        {/* Boat preview card */}
        <div className="w-full max-w-sm mx-auto mb-5 rounded-2xl overflow-hidden shadow-sm border border-border">
          <div className="relative h-32">
            <Image
              src="/images/boat.png"
              alt="Boat companion"
              fill
              className="object-cover"
              sizes="(max-width: 640px) 100vw, 400px"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
            <div className="absolute bottom-3 left-4 text-white">
              <p className="text-sm font-bold drop-shadow">⛵ Boat Ready</p>
            </div>
          </div>
        </div>

        {/* Buttons */}
        <div className="w-full max-w-sm mx-auto space-y-3 mt-auto">
          <button
            onClick={onNewTrip}
            className="w-full py-5 px-6 bg-primary text-white text-lg font-bold rounded-2xl shadow-lg shadow-primary/20 hover:bg-primary-dark active:scale-[0.97] transition-all"
          >
            Start New Trip
          </button>

          {hasSavedTrip && (
            <button
              onClick={onContinue}
              className="w-full py-5 px-6 bg-card-bg text-primary text-lg font-bold rounded-2xl shadow-sm border-2 border-primary/30 hover:border-primary/60 active:scale-[0.97] transition-all"
            >
              Continue Last Trip
            </button>
          )}
        </div>

        <p className="mt-6 text-xs text-muted text-center tracking-wide">
          RV &bull; Hitch &bull; Unhook &bull; Boat &bull; Trailer &bull; Food &bull; Custom
        </p>
      </div>
    </div>
  );
}

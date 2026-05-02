"use client";

import { useState } from "react";

interface NewTripFormProps {
  onSubmit: (name: string, departureDate: string, returnDate: string, destination: string) => void;
  onBack: () => void;
}

export default function NewTripForm({ onSubmit, onBack }: NewTripFormProps) {
  const [name, setName] = useState("");
  const [departureDate, setDepartureDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [destination, setDestination] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !departureDate) return;
    onSubmit(name.trim(), departureDate, returnDate, destination.trim());
  }

  const today = new Date().toISOString().split("T")[0];

  return (
    <div className="flex-1 flex flex-col">
      {/* Header */}
      <div className="bg-primary text-white px-5 py-4">
        <button
          onClick={onBack}
          className="text-white/80 font-medium text-base active:text-white transition-colors"
        >
          ← Back
        </button>
        <h1 className="text-2xl font-bold mt-2">New Trip</h1>
        <p className="text-sm opacity-80 mt-0.5">2023 Cougar 26RBS</p>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 flex flex-col px-5 py-6 max-w-lg mx-auto w-full">
        <div className="space-y-5 flex-1">
          <div>
            <label className="block text-sm font-bold text-muted mb-2 uppercase tracking-wide">
              Trip Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Lake Weekend"
              className="w-full px-4 py-4 text-lg rounded-2xl border-2 border-border bg-card-bg focus:border-primary focus:outline-none transition-colors"
              required
              autoFocus
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-muted mb-2 uppercase tracking-wide">
              Departure Date *
            </label>
            <input
              type="date"
              value={departureDate}
              onChange={(e) => setDepartureDate(e.target.value)}
              min={today}
              className="w-full px-4 py-4 text-lg rounded-2xl border-2 border-border bg-card-bg focus:border-primary focus:outline-none transition-colors"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-muted mb-2 uppercase tracking-wide">
              Return Date
            </label>
            <input
              type="date"
              value={returnDate}
              onChange={(e) => setReturnDate(e.target.value)}
              min={departureDate || today}
              className="w-full px-4 py-4 text-lg rounded-2xl border-2 border-border bg-card-bg focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-muted mb-2 uppercase tracking-wide">
              Destination
            </label>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="e.g. Lake Texoma"
              className="w-full px-4 py-4 text-lg rounded-2xl border-2 border-border bg-card-bg focus:border-primary focus:outline-none transition-colors"
            />
          </div>
        </div>

        <div className="pt-6 pb-4">
          <button
            type="submit"
            disabled={!name.trim() || !departureDate}
            className="w-full py-5 px-6 bg-primary text-white text-xl font-bold rounded-2xl shadow-lg shadow-primary/20 hover:bg-primary-dark active:scale-[0.97] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
          >
            Start Checklist
          </button>
        </div>
      </form>
    </div>
  );
}

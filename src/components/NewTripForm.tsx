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

  return (
    <div className="flex-1 flex flex-col px-6 py-8 max-w-lg mx-auto w-full">
      <button
        onClick={onBack}
        className="self-start text-primary font-medium mb-6 text-lg"
      >
        ← Back
      </button>

      <h1 className="text-2xl font-bold mb-8">New Trip</h1>

      <form onSubmit={handleSubmit} className="space-y-6 flex-1">
        <div>
          <label className="block text-sm font-semibold text-muted mb-2">
            Trip Name *
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Lake Weekend"
            className="w-full px-4 py-3 text-lg rounded-xl border-2 border-border bg-card-bg focus:border-primary focus:outline-none transition-colors"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-muted mb-2">
            Departure Date *
          </label>
          <input
            type="date"
            value={departureDate}
            onChange={(e) => setDepartureDate(e.target.value)}
            className="w-full px-4 py-3 text-lg rounded-xl border-2 border-border bg-card-bg focus:border-primary focus:outline-none transition-colors"
            required
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-muted mb-2">
            Return Date
          </label>
          <input
            type="date"
            value={returnDate}
            onChange={(e) => setReturnDate(e.target.value)}
            className="w-full px-4 py-3 text-lg rounded-xl border-2 border-border bg-card-bg focus:border-primary focus:outline-none transition-colors"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-muted mb-2">
            Destination
          </label>
          <input
            type="text"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="e.g. Lake Texoma"
            className="w-full px-4 py-3 text-lg rounded-xl border-2 border-border bg-card-bg focus:border-primary focus:outline-none transition-colors"
          />
        </div>

        <button
          type="submit"
          disabled={!name.trim() || !departureDate}
          className="w-full py-4 px-6 bg-primary text-white text-lg font-semibold rounded-2xl shadow-md hover:bg-primary-dark active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Start Checklist
        </button>
      </form>
    </div>
  );
}

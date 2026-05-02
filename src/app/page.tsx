"use client";

import { useState, useEffect } from "react";
import HomeScreen from "@/components/HomeScreen";
import NewTripForm from "@/components/NewTripForm";
import ChecklistScreen from "@/components/ChecklistScreen";
import { TripData, loadTrip, saveTrip, hasLastTrip } from "@/lib/storage";
import { getDefaultSections } from "@/lib/checklistData";

type Screen = "home" | "new-trip" | "checklist";

export default function Home() {
  const [screen, setScreen] = useState<Screen>("home");
  const [trip, setTrip] = useState<TripData | null>(null);
  const [hasSaved, setHasSaved] = useState(false);

  useEffect(() => {
    setHasSaved(hasLastTrip());
  }, []);

  function handleNewTrip(name: string, departureDate: string, returnDate: string, destination: string) {
    const newTrip: TripData = {
      id: Date.now().toString(),
      name,
      departureDate,
      returnDate,
      destination,
      sections: getDefaultSections(),
      createdAt: new Date().toISOString(),
    };
    saveTrip(newTrip);
    setTrip(newTrip);
    setHasSaved(true);
    setScreen("checklist");
  }

  function handleContinueTrip() {
    const saved = loadTrip();
    if (saved) {
      setTrip(saved);
      setScreen("checklist");
    }
  }

  function handleUpdateTrip(updated: TripData) {
    setTrip(updated);
    saveTrip(updated);
  }

  function handleGoHome() {
    setHasSaved(hasLastTrip());
    setScreen("home");
  }

  if (screen === "new-trip") {
    return <NewTripForm onSubmit={handleNewTrip} onBack={handleGoHome} />;
  }

  if (screen === "checklist" && trip) {
    return (
      <ChecklistScreen
        trip={trip}
        onUpdate={handleUpdateTrip}
        onNewTrip={() => setScreen("new-trip")}
        onHome={handleGoHome}
      />
    );
  }

  return (
    <HomeScreen
      hasSavedTrip={hasSaved}
      onNewTrip={() => setScreen("new-trip")}
      onContinue={handleContinueTrip}
    />
  );
}

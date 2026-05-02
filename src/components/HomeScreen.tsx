"use client";

interface HomeScreenProps {
  hasSavedTrip: boolean;
  onNewTrip: () => void;
  onContinue: () => void;
}

export default function HomeScreen({ hasSavedTrip, onNewTrip, onContinue }: HomeScreenProps) {
  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 py-12">
      <div className="text-center mb-12">
        <div className="text-6xl mb-4">🏕️</div>
        <h1 className="text-3xl font-bold text-foreground mb-2">
          Joe & Hilda
        </h1>
        <h2 className="text-xl text-muted font-medium">Trip Planner</h2>
      </div>

      <div className="w-full max-w-sm space-y-4">
        <button
          onClick={onNewTrip}
          className="w-full py-4 px-6 bg-primary text-white text-lg font-semibold rounded-2xl shadow-md hover:bg-primary-dark active:scale-[0.98] transition-all"
        >
          Start New Trip
        </button>

        {hasSavedTrip && (
          <button
            onClick={onContinue}
            className="w-full py-4 px-6 bg-card-bg text-primary text-lg font-semibold rounded-2xl shadow-md border-2 border-primary hover:bg-blue-50 active:scale-[0.98] transition-all"
          >
            Continue Last Trip
          </button>
        )}
      </div>

      <p className="mt-8 text-sm text-muted text-center">
        RV &bull; Boat &bull; Trailer &bull; Food &bull; Custom
      </p>
    </div>
  );
}

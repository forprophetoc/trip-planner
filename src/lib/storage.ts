import { ChecklistSection } from "./checklistData";

export interface TripData {
  id: string;
  name: string;
  departureDate: string;
  returnDate: string;
  destination: string;
  sections: ChecklistSection[];
  createdAt: string;
  completedAt?: string;
}

const TRIP_KEY = "jh-trip-planner-current";
const LAST_TRIP_KEY = "jh-trip-planner-last-id";

function isLocalStorageAvailable(): boolean {
  try {
    const test = "__storage_test__";
    localStorage.setItem(test, test);
    localStorage.removeItem(test);
    return true;
  } catch {
    return false;
  }
}

export function saveTrip(trip: TripData): void {
  if (!isLocalStorageAvailable()) return;
  localStorage.setItem(TRIP_KEY, JSON.stringify(trip));
  localStorage.setItem(LAST_TRIP_KEY, trip.id);
}

export function loadTrip(): TripData | null {
  if (!isLocalStorageAvailable()) return null;
  const data = localStorage.getItem(TRIP_KEY);
  if (!data) return null;
  try {
    return JSON.parse(data) as TripData;
  } catch {
    return null;
  }
}

export function hasLastTrip(): boolean {
  if (!isLocalStorageAvailable()) return false;
  return localStorage.getItem(TRIP_KEY) !== null;
}

export function clearTrip(): void {
  if (!isLocalStorageAvailable()) return;
  localStorage.removeItem(TRIP_KEY);
  localStorage.removeItem(LAST_TRIP_KEY);
}

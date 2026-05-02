export interface ChecklistItem {
  id: string;
  label: string;
  checked: boolean;
  editable?: boolean;
}

export interface ChecklistSection {
  id: string;
  title: string;
  emoji: string;
  items: ChecklistItem[];
}

export function getDefaultSections(): ChecklistSection[] {
  return [
    {
      id: "rv-pretrip",
      title: "RV Pre-Trip",
      emoji: "🚐",
      items: [
        { id: "rv-1", label: "Fridge door latched", checked: false },
        { id: "rv-2", label: "Freezer secure", checked: false },
        { id: "rv-3", label: "Cabinets latched", checked: false },
        { id: "rv-4", label: "Water heater off", checked: false },
        { id: "rv-5", label: "Water pump off", checked: false },
        { id: "rv-6", label: "Shore power disconnected", checked: false },
        { id: "rv-7", label: "AC units off", checked: false },
        { id: "rv-8", label: "Breakers checked", checked: false },
        { id: "rv-9", label: "Awning retracted", checked: false },
        { id: "rv-10", label: "Outdoor kitchen secured", checked: false },
        { id: "rv-11", label: "Outdoor refrigerator secured", checked: false },
        { id: "rv-12", label: "Windows closed", checked: false },
        { id: "rv-13", label: "Roof vents closed", checked: false },
        { id: "rv-14", label: "Cargo secured", checked: false },
        { id: "rv-15", label: "Heavy items balanced", checked: false },
        { id: "rv-16", label: "Tanks checked", checked: false },
        { id: "rv-17", label: "Water lines depressurized", checked: false },
      ],
    },
    {
      id: "hitch-tow",
      title: "Hitch / Tow Setup",
      emoji: "🔗",
      items: [
        { id: "ht-1", label: "Tongue jack block placed", checked: false },
        { id: "ht-2", label: "Jack set to witness mark height", checked: false },
        { id: "ht-3", label: "ProPride jacks fully loose", checked: false },
        { id: "ht-4", label: "Stinger installed", checked: false },
        { id: "ht-5", label: "Receiver pin secured", checked: false },
        { id: "ht-6", label: "Hitch seated", checked: false },
        { id: "ht-7", label: "Safety chains crossed inside bars", checked: false },
        { id: "ht-8", label: "Breakaway cable separate anchor point", checked: false },
        { id: "ht-9", label: "7-pin connected", checked: false },
        { id: "ht-10", label: "ProPride jacks tensioned evenly", checked: false },
        { id: "ht-11", label: "Tongue jack raised fully", checked: false },
        { id: "ht-12", label: "Tire pressures checked", checked: false },
        { id: "ht-13", label: "Lights tested", checked: false },
        { id: "ht-14", label: "Trailer brake test complete", checked: false },
      ],
    },
    {
      id: "boat",
      title: "Boat Needs",
      emoji: "⛵",
      items: [
        { id: "boat-1", label: "Drain plug", checked: false },
        { id: "boat-2", label: "Fuel check", checked: false },
        { id: "boat-3", label: "Battery charged", checked: false },
        { id: "boat-4", label: "Life jackets", checked: false },
        { id: "boat-5", label: "Registration onboard", checked: false },
      ],
    },
    {
      id: "trailer",
      title: "Trailer Needs",
      emoji: "🚛",
      items: [
        { id: "tr-1", label: "Coupler locked", checked: false },
        { id: "tr-2", label: "Safety chains attached", checked: false },
        { id: "tr-3", label: "Straps tight", checked: false },
        { id: "tr-4", label: "Lights working", checked: false },
      ],
    },
    {
      id: "food",
      title: "Pre-Food Purchase",
      emoji: "🛒",
      items: [
        { id: "food-1", label: "Ice", checked: false },
        { id: "food-2", label: "Water", checked: false },
        { id: "food-3", label: "Snacks", checked: false },
        { id: "food-4", label: "Breakfast items", checked: false },
        { id: "food-5", label: "Grill items", checked: false },
      ],
    },
    {
      id: "custom",
      title: "Custom To-Do",
      emoji: "📝",
      items: [
        { id: "custom-1", label: "", checked: false, editable: true },
        { id: "custom-2", label: "", checked: false, editable: true },
        { id: "custom-3", label: "", checked: false, editable: true },
        { id: "custom-4", label: "", checked: false, editable: true },
        { id: "custom-5", label: "", checked: false, editable: true },
      ],
    },
  ];
}

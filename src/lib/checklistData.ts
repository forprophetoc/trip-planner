export interface ChecklistItem {
  id: string;
  label: string;
  checked: boolean;
  editable?: boolean;
  critical?: boolean;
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
      id: "hitch-assist",
      title: "Hitch Assist",
      emoji: "🔗",
      items: [
        // Card 1: Prep
        { id: "ha-1", label: "Hands-free comms established", checked: false },
        { id: "ha-2", label: "ProPride jacks fully loose", checked: false },
        { id: "ha-3", label: "Stinger installed", checked: false },
        // Card 2: Backing
        { id: "ha-4", label: "Rear camera used while backing", checked: false },
        // Card 3: Stop Safety
        { id: "ha-5", label: "Spotter visibility confirmed", checked: false, critical: true },
        // Card 4: Chain Routing
        { id: "ha-6", label: "Hitch seated and secure", checked: false },
        { id: "ha-7", label: "Chains crossed inside bars", checked: false },
        { id: "ha-8", label: "Breakaway cable on separate anchor", checked: false },
        // Card 5: Securement (includes jack height)
        { id: "ha-9", label: "Jack set to 5\" between flanges", checked: false },
        { id: "ha-10", label: "7-pin connected", checked: false },
        { id: "ha-11", label: "ProPride jacks tensioned evenly", checked: false },
        { id: "ha-12", label: "Tongue jack raised fully", checked: false },
        // Card 6: Final Test
        { id: "ha-13", label: "All lights tested", checked: false },
        { id: "ha-14", label: "Trailer brake test complete", checked: false },
        { id: "ha-15", label: "Full walkaround complete", checked: false },
        // Card 7: Torque Reminder
        { id: "ha-16", label: "Torque check current for mileage", checked: false },
      ],
    },
    {
      id: "unhook-assist",
      title: "Unhook Assist",
      emoji: "🔓",
      items: [
        { id: "uh-1", label: "Chock trailer wheels", checked: false },
        { id: "uh-2", label: "Lower tongue jack to ground", checked: false },
        { id: "uh-3", label: "Disconnect 7-pin", checked: false },
        { id: "uh-4", label: "Disconnect breakaway cable", checked: false },
        { id: "uh-5", label: "Remove safety chains", checked: false },
        { id: "uh-6", label: "Release ProPride tension", checked: false },
        { id: "uh-7", label: "Remove stinger", checked: false },
        { id: "uh-8", label: "Lift hitch off ball", checked: false },
        { id: "uh-9", label: "Raise tongue jack fully", checked: false },
        { id: "uh-10", label: "Pull truck forward slowly", checked: false },
        { id: "uh-11", label: "Level trailer with stabilizers", checked: false },
        { id: "uh-12", label: "Connect shore power", checked: false },
      ],
    },
    {
      id: "cargo-weight",
      title: "Cargo & Weight",
      emoji: "⚖️",
      items: [
        { id: "cw-1", label: "Heavy items low and centered", checked: false },
        { id: "cw-2", label: "Nothing blocking emergency exit", checked: false },
        { id: "cw-3", label: "Outdoor storage latched", checked: false },
        { id: "cw-4", label: "Tongue weight within spec", checked: false },
        { id: "cw-5", label: "Tire pressures checked (trailer)", checked: false },
        { id: "cw-6", label: "Tire pressures checked (truck)", checked: false },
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
        { id: "tr-5", label: "Check trailer hubs", checked: false },
        { id: "tr-6", label: "Spare tire secured", checked: false },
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

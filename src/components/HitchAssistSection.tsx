"use client";

import { useState } from "react";
import Image from "next/image";
import { ChecklistSection, ChecklistItem } from "@/lib/checklistData";

interface HitchAssistSectionProps {
  section: ChecklistSection;
  onToggle: (itemId: string) => void;
}

function HitchCheckbox({ item, onToggle }: { item: ChecklistItem; onToggle: () => void }) {
  return (
    <button
      onClick={onToggle}
      className="w-full flex items-center gap-4 py-4 text-left active:bg-warm-tan/40 transition-colors rounded-xl px-2"
    >
      <div
        className="w-9 h-9 flex-shrink-0 rounded-xl border-[2.5px] flex items-center justify-center transition-all"
        style={{
          borderColor: item.checked ? "var(--success)" : "var(--border)",
          backgroundColor: item.checked ? "var(--success)" : "transparent",
        }}
      >
        {item.checked && (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M5 13l4 4L19 7" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        )}
      </div>
      <span className={`text-lg leading-snug font-medium transition-all ${item.checked ? "line-through text-muted" : ""}`}>
        {item.label}
      </span>
    </button>
  );
}

export default function HitchAssistSection({ section, onToggle }: HitchAssistSectionProps) {
  const [expanded, setExpanded] = useState(true);

  const checkedCount = section.items.filter((i) => i.checked).length;
  const totalCount = section.items.length;
  const allDone = checkedCount === totalCount && totalCount > 0;
  const progress = totalCount > 0 ? (checkedCount / totalCount) * 100 : 0;

  const itemMap: Record<string, ChecklistItem> = {};
  for (const item of section.items) {
    itemMap[item.id] = item;
  }

  return (
    <div className={`bg-card-bg rounded-2xl shadow-sm border overflow-hidden transition-all ${allDone ? "border-success/30" : "border-border"}`}>
      {/* Section header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between px-5 py-4.5 text-left active:bg-warm-tan/50 transition-colors"
      >
        <div className="flex items-center gap-3.5">
          <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-2xl ${allDone ? "bg-success/10" : "bg-warm-tan"}`}>
            {allDone ? "✅" : "🔗"}
          </div>
          <div>
            <h3 className="text-lg font-bold">Hitch Assist</h3>
            <p className="text-sm text-muted font-medium">
              {checkedCount} of {totalCount} complete
            </p>
          </div>
        </div>
        <svg
          width="22" height="22" viewBox="0 0 24 24" fill="none"
          className={`text-muted transition-transform duration-250 ${expanded ? "rotate-180" : ""}`}
        >
          <path d="M6 9l6 6 6-6" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </button>

      {/* Progress bar */}
      <div className="mx-5 h-2 bg-warm-tan rounded-full overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{ width: `${progress}%`, backgroundColor: allDone ? "var(--success)" : "var(--primary)" }}
        />
      </div>

      <div className={`section-content ${expanded ? "expanded" : ""}`}>
        <div>
          <div className="px-4 py-4 space-y-4">

            {/* ── CARD 1: Prep ── */}
            <div className="rounded-2xl border border-border overflow-hidden bg-warm-tan/30">
              <div className="bg-primary/10 px-5 py-5">
                <div className="flex items-center gap-3">
                  <span className="text-3xl">📋</span>
                  <div>
                    <p className="text-foreground text-lg font-bold">Step 1 — Prep</p>
                    <p className="text-muted text-sm">Communication &amp; hitch hardware</p>
                  </div>
                </div>
              </div>
              <div className="p-4 space-y-1">
                <p className="text-sm text-muted font-medium mb-2">
                  Establish communication before anyone moves. Loosen ProPride and install stinger before backing.
                </p>
                <HitchCheckbox item={itemMap["ha-1"]} onToggle={() => onToggle("ha-1")} />
                <HitchCheckbox item={itemMap["ha-2"]} onToggle={() => onToggle("ha-2")} />
                <HitchCheckbox item={itemMap["ha-3"]} onToggle={() => onToggle("ha-3")} />
              </div>
            </div>

            {/* ── CARD 2: Backing / Camera ── */}
            <div className="rounded-2xl border border-border overflow-hidden bg-warm-tan/30">
              <div className="bg-[#2d2a26] px-5 py-5">
                <div className="flex items-center gap-3 mb-2">
                  <span className="text-3xl">📷</span>
                  <div>
                    <p className="text-white text-lg font-bold">Step 2 — Backing</p>
                    <p className="text-white/70 text-sm">Use rear camera &amp; spotter</p>
                  </div>
                </div>
                <div className="bg-white/10 rounded-xl p-4 mt-2">
                  <p className="text-white/90 text-base leading-relaxed">
                    Use rear camera display while backing to align ball with coupler. Move slowly. Spotter directs with hand signals or phone.
                  </p>
                </div>
              </div>
              <div className="p-4">
                <HitchCheckbox item={itemMap["ha-4"]} onToggle={() => onToggle("ha-4")} />
              </div>
            </div>

            {/* ── CARD 3: STOP SAFETY ── */}
            <div className="rounded-2xl border-2 border-red-400 overflow-hidden bg-red-50">
              <div className="bg-red-600 px-5 py-6 text-center">
                <span className="text-4xl block mb-2">🛑</span>
                <p className="text-white text-2xl font-black tracking-wide leading-tight">
                  IF HELPER NOT VISIBLE
                </p>
                <p className="text-white text-3xl font-black tracking-wide mt-1">
                  STOP IMMEDIATELY
                </p>
              </div>
              <div className="p-4">
                <p className="text-red-800 text-base font-medium mb-3 text-center">
                  Never move the vehicle if you cannot see your spotter. Full stop. No exceptions.
                </p>
                <HitchCheckbox item={itemMap["ha-5"]} onToggle={() => onToggle("ha-5")} />
              </div>
            </div>

            {/* ── CARD 4: Chain Routing ── */}
            <div className="rounded-2xl border border-border overflow-hidden bg-warm-tan/30">
              <div className="relative h-48 overflow-hidden">
                <Image
                  src="/images/chain-routing.jpg"
                  alt="Safety chain routing reference"
                  fill
                  className="object-cover"
                  sizes="(max-width: 640px) 100vw, 600px"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4">
                  <p className="text-white text-lg font-bold drop-shadow-lg">
                    Step 4 — Chain Routing
                  </p>
                  <p className="text-white/80 text-sm drop-shadow">
                    Chains crossed inside sway bars
                  </p>
                </div>
              </div>
              <div className="p-4 space-y-1">
                <p className="text-sm text-muted font-medium mb-2">
                  Cross safety chains under the tongue and route inside the ProPride bars. Breakaway cable goes to a separate anchor point — never attach to the chains.
                </p>
                <HitchCheckbox item={itemMap["ha-6"]} onToggle={() => onToggle("ha-6")} />
                <HitchCheckbox item={itemMap["ha-7"]} onToggle={() => onToggle("ha-7")} />
                <HitchCheckbox item={itemMap["ha-8"]} onToggle={() => onToggle("ha-8")} />
              </div>
            </div>

            {/* ── CARD 5: Securement (with jack height ref) ── */}
            <div className="rounded-2xl border border-border overflow-hidden bg-warm-tan/30">
              <div className="relative h-64 overflow-hidden">
                <Image
                  src="/images/jack-height-ref.jpg"
                  alt="Jack height — 5 inches between flanges"
                  fill
                  className="object-contain bg-black/90"
                  sizes="(max-width: 640px) 100vw, 600px"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4">
                  <p className="text-white text-lg font-bold drop-shadow-lg">
                    Step 5 — Securement
                  </p>
                  <p className="text-white/80 text-sm drop-shadow">
                    5&quot; between flanges &mdash; verify all connections
                  </p>
                </div>
              </div>
              <div className="p-4 space-y-1">
                <p className="text-sm text-muted font-medium mb-2">
                  Set tongue jack to <span className="font-bold text-foreground">5 inches between flanges</span> (see reference). Verify all connections before raising jack.
                </p>
                <HitchCheckbox item={itemMap["ha-9"]} onToggle={() => onToggle("ha-9")} />
                <HitchCheckbox item={itemMap["ha-10"]} onToggle={() => onToggle("ha-10")} />
                <HitchCheckbox item={itemMap["ha-11"]} onToggle={() => onToggle("ha-11")} />
                <HitchCheckbox item={itemMap["ha-12"]} onToggle={() => onToggle("ha-12")} />
              </div>
            </div>

            {/* ── CARD 6: Final Test ── */}
            <div className="rounded-2xl border border-border overflow-hidden bg-warm-tan/30">
              <div className="bg-accent-amber/10 px-5 py-5">
                <div className="flex items-center gap-3">
                  <span className="text-3xl">✅</span>
                  <div>
                    <p className="text-foreground text-lg font-bold">Step 6 — Final Test</p>
                    <p className="text-muted text-sm">Lights, brakes, walkaround</p>
                  </div>
                </div>
              </div>
              <div className="p-4 space-y-1">
                <p className="text-sm text-muted font-medium mb-2">
                  Have spotter verify all running lights, brake lights, and turn signals. Test trailer brakes at low speed. Walk around entire rig before departure.
                </p>
                <HitchCheckbox item={itemMap["ha-13"]} onToggle={() => onToggle("ha-13")} />
                <HitchCheckbox item={itemMap["ha-14"]} onToggle={() => onToggle("ha-14")} />
                <HitchCheckbox item={itemMap["ha-15"]} onToggle={() => onToggle("ha-15")} />
              </div>
            </div>

            {/* ── CARD 7: Torque Reminder ── */}
            <div className="rounded-2xl border-2 border-accent-amber overflow-hidden bg-accent-amber-light">
              <div className="bg-accent-amber/20 px-5 py-5">
                <div className="flex items-center gap-3">
                  <span className="text-3xl">🔧</span>
                  <div>
                    <p className="text-foreground text-lg font-bold">Torque Reminder</p>
                    <p className="text-muted text-sm">Every 500 mi until 1,500 mi</p>
                  </div>
                </div>
              </div>
              <div className="p-4">
                <p className="text-base text-foreground font-medium leading-relaxed mb-3">
                  Retorque <span className="font-bold">all nuts and bolts to spec</span> every <span className="font-bold">500 miles</span> until <span className="font-bold">1,500 total driven miles</span> have been reached.
                </p>
                <div className="bg-card-bg rounded-xl p-3 border border-border mb-3">
                  <p className="text-sm text-muted font-medium mb-1">Schedule:</p>
                  <div className="space-y-1 text-sm">
                    <p className="flex items-center gap-2"><span className="font-bold w-20">500 mi</span> <span className="text-muted">— first retorque</span></p>
                    <p className="flex items-center gap-2"><span className="font-bold w-20">1,000 mi</span> <span className="text-muted">— second retorque</span></p>
                    <p className="flex items-center gap-2"><span className="font-bold w-20">1,500 mi</span> <span className="text-muted">— final retorque</span></p>
                  </div>
                </div>
                <HitchCheckbox item={itemMap["ha-16"]} onToggle={() => onToggle("ha-16")} />
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  );
}

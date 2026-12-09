"use client";

// Part guide card (FR-05, FR-06, D-31): what the selected part is, its specs, and the estimate line
// it is counted in. Parts never get a price of their own; prices come only from owner-set rates (FR-47).

import { X } from "lucide-react";
import { ESTIMATE_LINE_LABEL, partContext, partInfo, partSpecs, type EstimateLineKey } from "@/lib/customization/parts";
import { formatPeso } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { CustomizationOptions, DesignConfig, DesignLabels, Estimate } from "@/types";
import { useStudio, type StudioStore } from "./studioStore";

export function lineAmount(estimate: Estimate | null, line: EstimateLineKey): number | null {
  if (!estimate) return null;
  const b = estimate.breakdown;
  return line === "metal" ? b.metal : line === "stones" ? b.stones : (b.design ?? 0);
}

export function PartCard({
  store,
  config,
  options,
  labels,
  estimate,
  className,
}: {
  store: StudioStore;
  config: DesignConfig;
  options: CustomizationOptions;
  labels: DesignLabels;
  estimate: Estimate | null;
  className?: string;
}) {
  const { selected } = useStudio(store);
  if (!selected) return null;
  const info = partInfo(selected, partContext(config, options));
  const specs = partSpecs(selected, labels);
  const amount = lineAmount(estimate, info.line);
  const shared = info.line === "metal" ? "The band, head and prongs share this line: it is the metal's weight times the rate per gram." : null;

  return (
    <section
      aria-live="polite"
      aria-label={`About the ${info.title.toLowerCase()}`}
      className={cn("relative border border-black bg-white p-4 text-black", className)}
    >
      <button
        type="button"
        onClick={() => store.set({ selected: null })}
        className="absolute top-1 right-1 flex size-11 items-center justify-center hover:bg-grey-100"
        aria-label="Close the part guide"
      >
        <X className="size-5" aria-hidden />
      </button>
      <p className="pr-10 text-xs font-medium text-grey-700">{info.aka}</p>
      <h3 className="type-heading pr-10">{info.title}</h3>
      <p className="mt-2 text-[15px] leading-6">{info.text}</p>
      {specs.length > 0 && (
        <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">
          {specs.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-grey-700">{k}</dt>
              <dd className="text-right">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="mt-3 border-t border-grey-200 pt-3 text-[15px]">
        <p className="flex justify-between gap-3">
          <span>
            Counted in: <strong className="font-semibold">{ESTIMATE_LINE_LABEL[info.line]}</strong>
          </span>
          {amount !== null && amount > 0 && <span className="tabular-nums">{formatPeso(amount)}</span>}
        </p>
        <p className="mt-1 text-xs leading-5 text-grey-700">
          {amount === 0
            ? "This part adds nothing extra to the estimate for this design."
            : (shared ?? "Estimate only — final price is confirmed by the owner.")}
        </p>
      </div>
    </section>
  );
}

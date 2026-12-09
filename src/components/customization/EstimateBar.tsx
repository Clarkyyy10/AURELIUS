"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { EstimateNotice } from "@/components/shared/Text";
import { cn } from "@/lib/utils";
import { formatPeso, formatPesoExact, formatWeight } from "@/lib/utils/format";
import type { Estimate } from "@/types";

/** FR-06 — estimated weight and price, labelled as an estimate, with an expandable breakdown. */
export function EstimateBar({
  estimate,
  error,
  className,
  action,
}: {
  estimate: Estimate | null;
  error?: string | null;
  className?: string;
  action?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={cn("@container rounded-lg border border-line bg-paper p-3 shadow-[0_-6px_20px_-12px_rgba(28,27,25,0.25)] sm:p-4", className)}>
      <div className="flex flex-col gap-2.5 @sm:flex-row @sm:items-center @sm:gap-4">
        <div aria-live="polite" aria-atomic="true" className="min-w-0 flex-1">
          {estimate ? (
            <dl className="flex flex-wrap items-end gap-x-5 gap-y-1">
              <div>
                <dt className="text-xs text-muted-foreground">Estimated weight</dt>
                <dd className="tabular font-semibold whitespace-nowrap">{formatWeight(estimate.weightG)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Estimated price</dt>
                <dd className="tabular font-heading text-2xl leading-none font-semibold whitespace-nowrap text-ink">{formatPeso(estimate.price)}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-sm text-danger">{error ?? "Finish choosing your options to see an estimate."}</p>
          )}
          <EstimateNotice className="mt-1 text-[11px] leading-tight" />
        </div>
        {action && <div className="shrink-0 [&>*]:w-full @sm:[&>*]:w-auto">{action}</div>}
      </div>
      {estimate && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="inline-flex min-h-8 items-center gap-1 text-sm text-gold-dark hover:underline"
          >
            How this estimate is computed <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
          </button>
          {open && (
            <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-lg bg-muted/60 p-3 text-sm">
              <dt>Metal ({formatWeight(estimate.weightG)} × rate per gram)</dt>
              <dd className="tabular text-right">{formatPesoExact(estimate.breakdown.metal)}</dd>
              <dt>Stones</dt>
              <dd className="tabular text-right">{formatPesoExact(estimate.breakdown.stones)}</dd>
              <dt>Labor</dt>
              <dd className="tabular text-right">{formatPesoExact(estimate.breakdown.labor)}</dd>
              <dt>Finish</dt>
              <dd className="tabular text-right">{formatPesoExact(estimate.breakdown.finish)}</dd>
              {(estimate.breakdown.design ?? 0) > 0 && (
                <>
                  <dt>Design options</dt>
                  <dd className="tabular text-right">{formatPesoExact(estimate.breakdown.design ?? 0)}</dd>
                </>
              )}
              {estimate.breakdown.clasp > 0 && (
                <>
                  <dt>Clasp</dt>
                  <dd className="tabular text-right">{formatPesoExact(estimate.breakdown.clasp)}</dd>
                </>
              )}
              <dt className="border-t border-line pt-1 font-medium">Estimate (rounded to the nearest peso)</dt>
              <dd className="tabular border-t border-line pt-1 text-right font-medium">{formatPeso(estimate.price)}</dd>
            </dl>
          )}
        </div>
      )}
    </div>
  );
}

/** FR-06 — the itemized estimate shown inline under the options (storefront customizer). */
export function EstimateSummary({
  estimate,
  error,
  stones,
  highlight,
}: {
  estimate: Estimate | null;
  error?: string | null;
  stones?: number;
  /** the line the selected 3D part is counted in (part guide, D-31) */
  highlight?: "metal" | "stones" | "design";
}) {
  const b = estimate?.breakdown;
  const line = (label: string, value: number, key?: "metal" | "stones" | "design") => {
    const on = Boolean(key) && key === highlight;
    return (
      // Marked by a black bar, bold text and a word, not by colour alone (DESIGN.md §11).
      <div className={cn("flex justify-between gap-4 py-1.5", on && "-ml-3 border-l-4 border-black pl-2 font-semibold")}>
        <dt className={on ? "text-black" : "text-grey-700"}>
          {label}
          {on && <span className="ml-2 text-xs font-medium text-grey-700">selected part</span>}
        </dt>
        <dd className="tabular">{formatPesoExact(value)}</dd>
      </div>
    );
  };
  return (
    <section aria-labelledby="estimate-title" className="border-t border-black pt-8">
      <h2 id="estimate-title" className="mb-4 font-sans text-xl font-semibold">
        Estimate
      </h2>
      <div aria-live="polite" aria-atomic="true">
        {estimate && b ? (
          <dl className="text-[17px]">
            {line(`Metal, ${formatWeight(estimate.weightG)}`, b.metal, "metal")}
            {b.stones > 0 && line(stones ? `Stones, ${stones}` : "Stones", b.stones, "stones")}
            {line("Labor", b.labor)}
            {b.finish > 0 && line("Finishing", b.finish)}
            {(b.design ?? 0) > 0 && line("Design options", b.design ?? 0, "design")}
            {b.clasp > 0 && line("Clasp", b.clasp)}
            <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-black pt-3">
              <dt className="font-semibold">Estimated total</dt>
              <dd className="tabular text-2xl font-semibold">{formatPeso(estimate.price)}</dd>
            </div>
          </dl>
        ) : (
          <p className="flex items-start gap-1.5 text-[15px] font-semibold">Error: {error ?? "Finish choosing your options to see an estimate."}</p>
        )}
      </div>
      <p className="mt-4 text-[15px] leading-6 text-grey-700">
        Estimate only — final price is confirmed by the owner. It comes from the store&apos;s current rates; the owner sends the final price in a quotation.
      </p>
    </section>
  );
}

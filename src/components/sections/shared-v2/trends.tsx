"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/blocks/entity-header";
import { TrendChart } from "@/components/charts";
import { useCan } from "@/components/auth/session";
import type { Response } from "@/data/http/api-types";
import { chartColor } from "@/lib/tones";
import { Grid, Panel, Show, day, money } from "./kit";

const BUSINESSES = [
  { key: "real-estate", label: "Real estate" },
  { key: "events", label: "Events" },
  { key: "ecommerce", label: "Shop" },
] as const;
type Business = (typeof BUSINESSES)[number]["key"];
const METRIC: Record<string, string> = {
  occupancy: "Occupancy %",
  collection_rate: "Rent collected %",
  rent_roll: "Monthly rent roll",
  arrears: "Arrears",
  tickets_sold: "Tickets sold",
  event_revenue: "Ticket revenue",
  orders: "Orders",
  average_order_value: "Average order",
  gross_margin: "Gross margin",
  stock_value: "Stock value",
  stock_cover_days: "Days of stock",
};
type Point = { metric: string; date: string; value: number | string };

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);

/** KPI history (nightly snapshots) and forward-looking figures, per business. */
export function Trends() {
  const can = { "real-estate": useCan("real-estate", "view"), events: useCan("events", "view"), ecommerce: useCan("ecommerce", "view") };
  const allowed = BUSINESSES.filter((b) => can[b.key]);
  const [picked, setBusiness] = useState<Business>();
  const [days, setDays] = useState(90);
  const business = picked ?? allowed[0]?.key;
  const select = "h-9 rounded-control border border-input bg-surface px-3 text-sm";
  return (
    <div className="space-y-5">
      <PageHeader
        back={{ href: "/reports", label: "Reports" }}
        title="Trends and forecasts"
        actions={
          <>
            <select aria-label="Business" className={select} value={business ?? ""} onChange={(e) => setBusiness(e.target.value as Business)}>
              {allowed.map((b) => (
                <option key={b.key} value={b.key}>{b.label}</option>
              ))}
            </select>
            <select aria-label="Period" className={select} value={days} onChange={(e) => setDays(Number(e.target.value))}>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
              <option value={365}>12 months</option>
            </select>
          </>
        }
      />
      {business ? (
        <>
          <Forecast business={business} />
          <Show<{ items: Point[] }> url={`/kpis?business=${business}&from=${iso(days)}&to=${iso(0)}`}>
            {({ items }) => {
              const metrics = [...new Set(items.map((p) => p.metric))];
              return metrics.length ? (
                <div className="grid gap-4 lg:grid-cols-2">
                  {metrics.map((m) => (
                    <Panel key={m} title={METRIC[m] ?? m}>
                      <TrendChart data={items.filter((p) => p.metric === m).map((p) => ({ date: p.date.slice(5), value: Number(p.value) }))} xKey="date" series={[{ key: "value", label: METRIC[m] ?? m, color: chartColor.brand }]} height={200} />
                    </Panel>
                  ))}
                </div>
              ) : (
                <Panel>
                  <p className="text-sm text-ink-4">No history yet. Figures are recorded every night.</p>
                </Panel>
              );
            }}
          </Show>
        </>
      ) : (
        <p className="text-sm text-ink-4">You have no business figures to see.</p>
      )}
    </div>
  );
}

function Forecast({ business }: { business: Business }) {
  if (business === "real-estate")
    return (
      <Panel title="Rent roll, next 12 months">
        <Show<Response<"/api/v1/forecasts/rent-roll", "get">> url="/forecasts/rent-roll">
          {({ items }) => (
            <>
              <TrendChart data={items.map((m) => ({ month: m.period, expected: m.expected }))} xKey="month" series={[{ key: "expected", label: "Expected rent", color: chartColor.brand }]} height={220} />
              <Grid head={["Month", "Leases", "Expected"]} empty="No leases." rows={items.map((m) => ({ key: m.period, cells: [m.period, m.leases, money(m.expected)] }))} />
            </>
          )}
        </Show>
      </Panel>
    );
  if (business === "events")
    return (
      <Panel title="Break-even, upcoming events">
        <Show<Response<"/api/v1/forecasts/break-even", "get">> url="/forecasts/break-even">
          {({ items }) => (
            <Grid
              head={["Event", "Budget", "Ticket revenue", "Still to cover", "Tickets needed"]}
              empty="No upcoming events."
              rows={items.map((e) => ({ key: e.slug, cells: [<Link key="e" href={`/events/${e.slug}`} className="underline">{e.name}</Link>, money(e.cost), money(e.revenue), money(e.gap), e.ticketsNeeded ?? "No price yet"] }))}
            />
          )}
        </Show>
      </Panel>
    );
  return (
    <Panel title="Stock reorder dates">
      <Show<Response<"/api/v1/forecasts/reorder", "get">> url="/forecasts/reorder">
        {({ items }) => (
          <Grid
            head={["Item", "Location", "Available", "Reorder at", "Sold (30 days)", "Reorder by"]}
            empty="No item has a reorder point yet."
            rows={items.slice(0, 100).map((i) => ({ key: `${i.sku}-${i.location}`, cells: [`${i.name} (${i.sku})`, i.location, i.available, i.reorderPoint, i.soldLast30, i.reorderOn ? day(i.reorderOn) : "Not selling"] }))}
          />
        )}
      </Show>
    </Panel>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Building2,
  Monitor,
  MonitorCheck,
  TrainFront,
} from "lucide-react";
import { KpiStatCard } from "@/components/dashboard/kpi-stat-card";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { useDashboardState } from "@/components/layout/dashboard-context";
import { formatCountValue } from "@/lib/dashboard-adapter";

export function SuperAdminDashboardView() {
  const { summary } = useDashboardState();
  const { counts, displayHealth } = summary;

  return (
    <div className="animate-fade-slide-up space-y-5">
      {/* Page Title */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Central Dashboard
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          System overview for COACHGUIDE CENTRAL
        </p>
      </div>

      {/* Summary Cards */}
      <section aria-label="Dashboard summary metrics">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <KpiStatCard
            title="Division"
            value={counts.divisions}
            icon={Building2}
            tone="indigo"
            href="/divisions"
          />
          <KpiStatCard
            title="Stations"
            value={counts.stations}
            icon={TrainFront}
            tone="emerald"
            href="/stations"
          />
          <KpiStatCard
            title="Live Display"
            value={counts.onlineDisplays}
            icon={Monitor}
            tone="emerald"
            href="/displays"
          />
        </div>
      </section>

      {/* Row 1: Train Arrivals */}
      <div className="grid grid-cols-1 gap-5">
        <SectionCard
          title="Train Arrivals"
          icon={TrainFront}
          iconClassName="text-blue-600"
          headerAction={
            <Link
              href="/trains/live"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700"
            >
              <span>View All</span>
              <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          <EmptyState
            icon={TrainFront}
            title="No train arrivals available"
            description="Train arrival information will appear here."
          />
        </SectionCard>
      </div>

      {/* Row 2: Display Devices Status & Alerts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SectionCard
          title="Display Devices Status"
          icon={Monitor}
          iconClassName="text-blue-600"
        >
          <div className="grid grid-cols-1 gap-3.5 py-2">
            <div className="flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/40 p-4">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <MonitorCheck className="size-5.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-600">
                  Live Display
                </div>
                <div className="mt-1 font-mono text-xl font-semibold text-slate-900">
                  {formatCountValue(displayHealth.online)}
                </div>
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Alerts"
          icon={Bell}
          iconClassName="text-blue-600"
          headerAction={
            <Link
              href="/alerts"
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700"
            >
              <span>View All</span>
              <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          <EmptyState
            icon={Bell}
            title="No alerts available"
            description="System alerts will appear here."
          />
        </SectionCard>
      </div>
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Building2,
  Clock,
  Layers,
  MapPin,
  Monitor,
  MonitorCheck,
  Ruler,
  TrainFront,
} from "lucide-react";
import { KpiStatCard, type KpiTone } from "@/components/dashboard/kpi-stat-card";
import { SectionCard } from "@/components/dashboard/section-card";
import { EmptyState } from "@/components/dashboard/empty-state";
import { useDashboardState } from "@/components/layout/dashboard-context";
import { formatCountValue } from "@/lib/dashboard-adapter";
import type { UserRole } from "@/types/coachguide";

interface RoleDashboardViewProps {
  role: Exclude<UserRole, "SUPER_ADMIN">;
}

interface RoleConfig {
  title: string;
  subtitle: string;
  prefix: string;
  kpis: Array<{
    title: string;
    icon: typeof Building2;
    tone: KpiTone;
    href: string;
  }>;
  primaryLeft: {
    title: string;
    linkLabel: string;
    href: string;
    emptyTitle: string;
    emptyDescription: string;
    icon: typeof TrainFront;
  };
  primaryRight?: {
    title: string;
    linkLabel: string;
    href: string;
    emptyTitle: string;
    emptyDescription: string;
    icon: typeof Layers;
  };
}

const ROLE_CONFIGS: Record<Exclude<UserRole, "SUPER_ADMIN">, RoleConfig> = {
  DIVISIONAL_ADMIN: {
    title: "Divisional Dashboard",
    subtitle: "Stations, display devices, and arrivals overview",
    prefix: "/divisional",
    kpis: [
      {
        title: "Stations",
        icon: Building2,
        tone: "blue",
        href: "/divisional/stations",
      },
      {
        title: "Platforms",
        icon: Ruler,
        tone: "indigo",
        href: "/divisional/platforms",
      },
      {
        title: "Upcoming Arrivals",
        icon: Clock,
        tone: "amber",
        href: "/divisional/trains/live",
      },
      {
        title: "Live Display",
        icon: Monitor,
        tone: "emerald",
        href: "/divisional/displays",
      },
    ],
    primaryLeft: {
      title: "Upcoming Arrivals",
      linkLabel: "View All",
      href: "/divisional/trains/live",
      emptyTitle: "No upcoming arrivals available",
      emptyDescription: "Division train arrival information will appear here.",
      icon: TrainFront,
    },
  },
  STATION_ADMIN: {
    title: "Station Dashboard",
    subtitle: "Today's trains, active coach guidance, and LED health",
    prefix: "/station",
    kpis: [
      {
        title: "Today's Trains",
        icon: TrainFront,
        tone: "blue",
        href: "/station/trains/live",
      },
      {
        title: "Active Guidance",
        icon: Clock,
        tone: "amber",
        href: "/station/coach-mapping",
      },
      {
        title: "Platforms",
        icon: Ruler,
        tone: "indigo",
        href: "/station/platforms",
      },
      {
        title: "Boarding Zones",
        icon: MapPin,
        tone: "emerald",
        href: "/station/boarding-zones",
      },
      {
        title: "Live Display",
        icon: Monitor,
        tone: "emerald",
        href: "/station/displays",
      },
    ],
    primaryLeft: {
      title: "Today's Trains & Arrivals",
      linkLabel: "View All",
      href: "/station/trains/live",
      emptyTitle: "No trains scheduled",
      emptyDescription: "Today's arriving trains for this station will appear here.",
      icon: TrainFront,
    },
    primaryRight: {
      title: "Active Coach Guidance",
      linkLabel: "Preview Mapping",
      href: "/station/coach-mapping",
      emptyTitle: "No active guidance",
      emptyDescription:
        "Coach guidance mappings in T-60/15/10 windows will appear here.",
      icon: Layers,
    },
  },
};

export function RoleDashboardView({ role }: RoleDashboardViewProps) {
  const { summary } = useDashboardState();
  const cfg = ROLE_CONFIGS[role];

  return (
    <div className="animate-fade-slide-up space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {cfg.title}
        </h1>
        <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
          {cfg.subtitle}
        </p>
      </div>

      {/* Scoped KPI Row */}
      <section aria-label={`${cfg.title} summary metrics`}>
        <div
          className={`grid grid-cols-2 gap-3 ${
            cfg.kpis.length <= 4
              ? "lg:grid-cols-4"
              : "sm:grid-cols-3 lg:grid-cols-5"
          }`}
        >
          {cfg.kpis.map((kpi) => (
            <KpiStatCard
              key={kpi.title}
              title={kpi.title}
              value={null}
              icon={kpi.icon}
              tone={kpi.tone}
              href={kpi.href}
            />
          ))}
        </div>
      </section>

      {/* Row 1 */}
      <div
        className={`grid grid-cols-1 gap-5 ${
          cfg.primaryRight ? "lg:grid-cols-2" : ""
        }`}
      >
        <SectionCard
          title={cfg.primaryLeft.title}
          icon={cfg.primaryLeft.icon}
          headerAction={
            <Link
              href={cfg.primaryLeft.href}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700"
            >
              <span>{cfg.primaryLeft.linkLabel}</span>
              <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          <EmptyState
            icon={cfg.primaryLeft.icon}
            title={cfg.primaryLeft.emptyTitle}
            description={cfg.primaryLeft.emptyDescription}
          />
        </SectionCard>

        {cfg.primaryRight && (
          <SectionCard
            title={cfg.primaryRight.title}
            icon={cfg.primaryRight.icon}
            headerAction={
              <Link
                href={cfg.primaryRight.href}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700"
              >
                <span>{cfg.primaryRight.linkLabel}</span>
                <ArrowRight className="size-3.5" />
              </Link>
            }
          >
            <EmptyState
              icon={cfg.primaryRight.icon}
              title={cfg.primaryRight.emptyTitle}
              description={cfg.primaryRight.emptyDescription}
            />
          </SectionCard>
        )}
      </div>

      {/* Row 2: Display Health & Alerts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SectionCard
          title="Display Health"
          icon={Monitor}
          headerAction={
            <Link
              href={`${cfg.prefix}/displays`}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 transition-colors hover:text-blue-700"
            >
              <span>View All</span>
              <ArrowRight className="size-3.5" />
            </Link>
          }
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
                  {formatCountValue(summary.displayHealth.online)}
                </div>
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Recent Alerts"
          icon={Bell}
          headerAction={
            <Link
              href={`${cfg.prefix}/alerts`}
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
            description="Scoped operational alerts will appear here."
          />
        </SectionCard>
      </div>
    </div>
  );
}

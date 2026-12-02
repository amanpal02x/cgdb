"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { TrainFront } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
  useSidebar,
} from "@/components/ui/sidebar";
import { getNavIcon } from "@/lib/nav-icons";
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";
import { cn } from "cn";
import type { NavCategoryConfig, UserRole } from "@/types/coachguide";

interface AppSidebarProps {
  categories: NavCategoryConfig[];
  role: UserRole;
  roleLabel: string;
  scopeLabel: string;
}

export function AppSidebar({ categories, role, roleLabel }: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpenMobile, isMobile } = useSidebar();

  const homeHref = ROLE_HOME_PATH[role];
  const normalizedPath =
    pathname === "/" ? homeHref : pathname.replace(/\/+$/, "");

  const exactOnlyPaths = new Set([
    homeHref,
    "/trains",
    "/displays",
    "/api-management",
    "/divisional/displays",
    "/station/displays",
  ]);

  const navigateTo = (href: string) => {
    router.push(href);
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  return (
    <Sidebar
      collapsible="icon"
      className="border-r border-sidebar-border bg-[#0A192F] text-slate-200"
    >
      {/* Brand Header */}
      <div className="px-3.5 py-4">
        <button
          type="button"
          onClick={() => navigateTo(homeHref)}
          className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-1 py-0.5 text-left transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#152D52] text-sky-300 ring-1 ring-sky-400/25">
            <TrainFront className="size-5" />
          </div>
          <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
            <div className="truncate text-sm font-bold tracking-wide text-white">
              COACHGUIDE
            </div>
            <div className="truncate text-[11px] font-semibold tracking-wider text-slate-200">
              CENTRAL
            </div>
            <div className="truncate text-[10px] text-slate-400">
              {role === "SUPER_ADMIN"
                ? "Railway Coach Guidance System"
                : `${roleLabel} • Coach Guidance`}
            </div>
          </div>
        </button>
      </div>

      <SidebarSeparator className="mx-3 bg-slate-700/50" />

      {/* Role-Filtered Navigation Categories */}
      <SidebarContent className="sidebar-scroll px-2 py-2.5">
        {categories.map((category, index) => (
          <React.Fragment key={category.id}>
            {index > 0 && (
              <SidebarSeparator className="mx-2 my-2 bg-slate-700/45" />
            )}
            <SidebarGroup className="p-0">
              {category.label && (
                <div className="px-2.5 pb-1.5 pt-0.5 text-[10px] font-semibold tracking-wider text-slate-400/80 uppercase group-data-[collapsible=icon]:hidden">
                  {category.label}
                </div>
              )}
              <SidebarGroupContent>
                <SidebarMenu className="gap-0.5">
                  {category.items.map((item) => {
                    const Icon = getNavIcon(item.iconKey);
                    const isActive =
                      normalizedPath === item.href ||
                      (!exactOnlyPaths.has(item.href) &&
                        normalizedPath.startsWith(`${item.href}/`));

                    return (
                      <SidebarMenuItem key={item.id}>
                        <SidebarMenuButton
                          type="button"
                          isActive={isActive}
                          tooltip={item.title}
                          onMouseEnter={() => router.prefetch(item.href)}
                          onClick={() => navigateTo(item.href)}
                          className={cn(
                            "h-9 cursor-pointer rounded-lg px-2.5 text-[13px] font-normal text-slate-300 transition-all duration-150",
                            "hover:bg-white/8 hover:text-white",
                            "data-active:bg-[#1D63DC] data-active:font-medium data-active:text-white data-active:shadow-sm"
                          )}
                        >
                          <Icon
                            className={cn(
                              "size-4 shrink-0",
                              isActive ? "text-white" : "text-slate-400"
                            )}
                          />
                          <span className="truncate">{item.title}</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </React.Fragment>
        ))}
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}

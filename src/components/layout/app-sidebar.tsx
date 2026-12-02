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

export function AppSidebar({ categories, role, roleLabel, scopeLabel }: AppSidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { setOpenMobile, isMobile } = useSidebar();

  const homeHref = ROLE_HOME_PATH[role];
  const normalizedPath =
    pathname === "/" ? homeHref : pathname.replace(/\/+$/, "");

  const navItems = React.useMemo(
    () => categories.flatMap((category) => category.items),
    [categories]
  );

  React.useEffect(() => {
    for (const item of navItems) {
      router.prefetch(item.href);
    }
  }, [navItems, router]);

  const exactOnlyPaths = new Set([
    homeHref,
    "/divisions",
    "/users",
    "/simulator",
    "/divisional/users",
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
      className="border-r border-slate-800/80 bg-[#0A192F] text-slate-200"
    >
      {/* Brand Header */}
      <div className="px-3.5 py-4">
        <button
          type="button"
          onClick={() => navigateTo(homeHref)}
          className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-1.5 py-1 text-left transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FACC15] to-amber-400 text-[#0A192F] shadow-sm">
            <TrainFront className="size-5 stroke-[2.2]" />
          </div>
          <div className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
            <div className="truncate text-sm font-extrabold tracking-wide text-white">
              COACHGUIDE
            </div>
            <div className="mt-0.5 truncate text-[11px] font-semibold tracking-wider text-sky-300">
              {role === "SUPER_ADMIN" ? "CENTRAL" : scopeLabel.toUpperCase()}
            </div>
          </div>
        </button>
      </div>

      <SidebarSeparator className="mx-3 bg-slate-700/45" />

      {/* Unified Single-List Navigation (No Bifurcation) */}
      <SidebarContent className="sidebar-scroll px-2.5 py-3">
        <SidebarGroup className="p-0">
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {navItems.map((item) => {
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
                        "h-10 cursor-pointer rounded-xl px-3 text-[13px] font-medium text-slate-300 transition-all duration-150",
                        "hover:bg-white/8 hover:text-white",
                        "data-active:bg-gradient-to-r data-active:from-blue-600 data-active:to-blue-500 data-active:font-semibold data-active:text-white data-active:shadow-sm data-active:ring-1 data-active:ring-white/15"
                      )}
                    >
                      <Icon
                        className={cn(
                          "size-4 shrink-0 transition-colors",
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
      </SidebarContent>

      <SidebarRail />
    </Sidebar>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, Menu } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSidebar } from "@/components/ui/sidebar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { findNavItemByPath } from "@/config/navigation";
import { useAuth } from "@/hooks/use-auth";
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";
import { useDashboardState } from "@/components/layout/dashboard-context";

export function TopHeader() {
  const pathname = usePathname();
  const { toggleSidebar } = useSidebar();
  const { user } = useDashboardState();
  const { logout } = useAuth();

  const currentNav = findNavItemByPath(pathname, user.role);
  const homeHref = ROLE_HOME_PATH[user.role];
  const stationDetailMatch = pathname.match(/\/stations\/([a-z0-9_-]+)$/i);
  const stationDetailCode = stationDetailMatch ? stationDetailMatch[1].toUpperCase() : null;
  const stationParentHref =
    user.role === "SUPER_ADMIN"
      ? "/stations"
      : user.role === "DIVISIONAL_ADMIN"
        ? "/divisional/stations"
        : "/station/dashboard";

  const initials = (user.name || user.roleLabel)
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-2">
      <div className="flex min-w-0 items-center gap-3">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleSidebar}
                aria-label="Toggle sidebar"
                className="size-8 shrink-0 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              >
                <Menu className="size-4.5" />
              </Button>
            }
          />
          <TooltipContent side="bottom">Toggle navigation</TooltipContent>
        </Tooltip>

        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap truncate">
            <BreadcrumbItem>
              <BreadcrumbLink
                render={<Link href={homeHref} />}
                className="text-xs font-medium text-slate-500 hover:text-slate-900"
              >
                Home
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            {stationDetailCode ? (
              <>
                <BreadcrumbItem className="min-w-0">
                  <BreadcrumbLink
                    render={<Link href={stationParentHref} />}
                    className="truncate text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    {currentNav?.title ?? "Stations"}
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbPage className="font-mono text-xs font-bold text-slate-800 sm:text-sm">
                    {stationDetailCode}
                  </BreadcrumbPage>
                </BreadcrumbItem>
              </>
            ) : (
              <BreadcrumbItem className="min-w-0">
                <BreadcrumbPage className="truncate text-xs font-semibold text-slate-800 sm:text-sm">
                  {currentNav?.title ?? "Dashboard"}
                </BreadcrumbPage>
              </BreadcrumbItem>
            )}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      {/* Authenticated User Profile Menu (No role switching) */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                className="h-8.5 gap-2 rounded-lg border-slate-200 bg-white px-2.5 text-left shadow-2xs hover:bg-slate-50"
              >
                <Avatar size="sm" className="size-5.5">
                  <AvatarFallback className="bg-[#0A192F] text-[10px] font-semibold text-white">
                    {initials || "AD"}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden sm:inline text-xs font-medium text-slate-800">
                  {user.name}
                </span>
                <ChevronDown className="size-3.5 text-slate-400" />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="py-2">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {user.name}
                </div>
                <div className="text-[11px] font-normal text-slate-500 truncate">
                  {user.email}
                </div>
                <div className="mt-1 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                  {user.roleLabel} · {user.scopeLabel}
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => void logout()}
              className="cursor-pointer text-xs"
            >
              <LogOut className="size-3.5" />
              <span>Sign Out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

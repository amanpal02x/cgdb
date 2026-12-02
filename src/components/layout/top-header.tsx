"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  KeyRound,
  LogOut,
  Menu,
  Monitor,
  Shield,
  Sliders,
  User,
} from "lucide-react";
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
import { ROLE_HOME_PATH } from "@/lib/dashboard-adapter";
import { useDashboardState } from "@/components/layout/dashboard-context";

export function TopHeader() {
  const pathname = usePathname();
  const { toggleSidebar } = useSidebar();
  const { user } = useDashboardState();

  const currentNav = findNavItemByPath(pathname, user.role);
  const homeHref = ROLE_HOME_PATH[user.role];

  const initials = user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6">
      {/* Left: Sidebar Toggle + Breadcrumbs */}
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
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate text-xs font-semibold text-slate-800 sm:text-sm">
                {currentNav?.title ?? "Dashboard"}
              </BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      {/* Right: Admin Profile & Role Console Switcher Dropdown */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="outline"
                className="h-8.5 gap-2 rounded-lg border-slate-200 bg-white px-2.5 text-left shadow-2xs hover:bg-slate-50"
              >
                <Avatar size="sm" className="size-5.5">
                  <AvatarFallback className="bg-slate-100 text-[10px] font-semibold text-slate-700">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden sm:inline text-xs font-medium text-slate-800">
                  {user.roleLabel}
                </span>
                <ChevronDown className="size-3.5 text-slate-400" />
              </Button>
            }
          />
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="py-2">
                <div className="text-xs font-semibold text-slate-900">
                  {user.name}
                </div>
                <div className="text-[11px] font-normal text-slate-500">
                  {user.roleLabel} • {user.scopeLabel}
                </div>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="py-1 text-[10px] uppercase tracking-wider text-slate-400">
                Admin Role Consoles
              </DropdownMenuLabel>
              <DropdownMenuItem
                render={<Link href="/dashboard" />}
                className="cursor-pointer text-xs"
              >
                <Shield className="size-3.5" />
                <span>Super Admin</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                render={<Link href="/divisional/dashboard" />}
                className="cursor-pointer text-xs"
              >
                <Shield className="size-3.5" />
                <span>Divisional Admin (18 pages)</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                render={<Link href="/station/dashboard" />}
                className="cursor-pointer text-xs"
              >
                <Shield className="size-3.5" />
                <span>Station Admin (14 pages)</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="py-1 text-[10px] uppercase tracking-wider text-slate-400">
                Kiosk &amp; Station Tools
              </DropdownMenuLabel>
              <DropdownMenuItem
                render={<Link href="/display" />}
                className="cursor-pointer text-xs"
              >
                <Monitor className="size-3.5" />
                <span>Passenger Display Board</span>
              </DropdownMenuItem>
              <DropdownMenuItem
                render={<Link href="/setup" />}
                className="cursor-pointer text-xs"
              >
                <Sliders className="size-3.5" />
                <span>Station Setup Console</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem disabled className="text-xs">
                <User className="size-3.5" />
                <span>My Profile</span>
              </DropdownMenuItem>
              <DropdownMenuItem disabled className="text-xs">
                <KeyRound className="size-3.5" />
                <span>Change Password</span>
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled variant="destructive" className="text-xs">
              <LogOut className="size-3.5" />
              <span>Sign Out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}

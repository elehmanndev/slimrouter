"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, Gauge, KeyRound, Layers, LogOut, Plug, Settings, Waypoints, ScrollText, Sparkles } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { ThemeToggle } from "@/components/app/theme-toggle";

const nav = [
  { href: "/", label: "Overview", icon: Gauge },
  { href: "/providers", label: "Providers", icon: Plug },
  { href: "/models", label: "Models & combos", icon: Layers },
  { href: "/keys", label: "API keys", icon: KeyRound },
  { href: "/usage", label: "Usage", icon: Activity },
  { href: "/quota", label: "Quota", icon: Waypoints },
  { href: "/tweaks", label: "Tweaks", icon: Sparkles },
  { href: "/logs", label: "Logs", icon: ScrollText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <Sidebar collapsible="icon" variant="inset">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/" />}>
              <div className="knob flex size-8 items-center justify-center rounded-full bg-primary">
                <span className="size-2 rounded-full bg-primary-foreground" />
              </div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate text-[17px] font-bold tracking-[-0.03em]">slimrouter<span className="text-primary">.</span></span>
                <span className="truncate text-[11px] uppercase tracking-[0.12em] text-muted-foreground">AI gateway</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel className="text-[10px] uppercase tracking-[0.14em]">Gateway</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.map((item) => {
                const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton isActive={active} tooltip={item.label} className="rounded-full data-active:bg-card data-active:font-semibold data-active:knob" render={<Link href={item.href} />}>
                      <item.icon className={active ? "text-primary" : undefined} />
                      <span>{item.label}</span>
                      {active ? <span className="led ml-auto group-data-[collapsible=icon]:hidden" /> : null}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem className="flex items-center gap-1">
            <ThemeToggle />
            <SidebarMenuButton
              tooltip="Sign out"
              onClick={async () => {
                await fetch("/api/admin/logout", { method: "POST" });
                router.push("/login");
                router.refresh();
              }}
            >
              <LogOut />
              <span>Sign out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

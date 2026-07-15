import {
  FileText,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  Sparkles,
  UserRound,
} from "lucide-react"
import { Link, NavLink, useLocation } from "react-router-dom"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarSeparator,
} from "@/components/ui/sidebar"

const dashboardNav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/dashboard/analyze", label: "Analyze Content", icon: Search },
  { to: "/dashboard/reports", label: "Past Reports", icon: FileText },
  { to: "/dashboard/settings", label: "Profile & Settings", icon: Settings },
]

function AppSidebar({ onLogout, userName }: { onLogout: () => void; userName: string }) {
  const location = useLocation()

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="p-3 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              tooltip="GEO Analyzer"
              className="group-data-[collapsible=icon]:size-9! group-data-[collapsible=icon]:justify-center"
              render={<Link to="/dashboard" />}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-2xl bg-primary text-primary-foreground group-data-[collapsible=icon]:size-8">
                <Sparkles className="size-4" />
              </span>
              <span className="grid min-w-0 text-left leading-tight group-data-[collapsible=icon]:hidden">
                <span className="font-semibold">GEO Analyzer</span>
                <span className="text-xs text-sidebar-foreground/60">Content insights</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="group-data-[collapsible=icon]:items-center">
        <SidebarGroup className="group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
          <SidebarGroupContent>
            <SidebarMenu className="group-data-[collapsible=icon]:items-center">
              {dashboardNav.map((item) => {
                const isActive =
                  item.to === "/dashboard"
                    ? location.pathname === item.to
                    : location.pathname.startsWith(item.to)

                return (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton
                      tooltip={item.label}
                      isActive={isActive}
                      className="group-data-[collapsible=icon]:size-9! group-data-[collapsible=icon]:justify-center"
                      render={<NavLink end={item.to === "/dashboard"} to={item.to} />}
                    >
                      <item.icon />
                      <span className="group-data-[collapsible=icon]:hidden">{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter className="p-3 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
        <SidebarMenu className="group-data-[collapsible=icon]:items-center">
          <SidebarMenuItem>
            <SidebarMenuButton tooltip={userName} className="cursor-default group-data-[collapsible=icon]:size-9! group-data-[collapsible=icon]:justify-center">
              <UserRound />
              <span className="truncate group-data-[collapsible=icon]:hidden">{userName}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton tooltip="Logout" className="group-data-[collapsible=icon]:size-9! group-data-[collapsible=icon]:justify-center" onClick={onLogout}>
              <LogOut />
              <span className="group-data-[collapsible=icon]:hidden">Logout</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}

export { AppSidebar }

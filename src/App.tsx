import { Navigate, Outlet, Route, Routes, useLocation } from "react-router"

import { AppSidebar } from "@/components/app-sidebar"
import { CommandMenuProvider } from "@/components/command-menu"
import { SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { HomePage } from "@/pages/home"
import { IdeasPage } from "@/pages/ideas"
import { NotFoundPage } from "@/pages/not-found"
import { ReelStagePage } from "@/pages/reels"
import { JobsPage, LibraryPage, PerformancePage, PlaybookPage, ReferencesPage } from "@/pages/sections"
import { SettingsPage } from "@/pages/settings"

function sidebarDefaultOpen() {
  const match = document.cookie.match(/(?:^|; )sidebar_state=(true|false)/)
  return match ? match[1] === "true" : true
}

function Layout() {
  const { pathname } = useLocation()
  const fullBleed = pathname.startsWith("/reels")
  return (
    <SidebarProvider
      defaultOpen={sidebarDefaultOpen()}
      style={{ "--header-height": "3.5rem" } as React.CSSProperties}
    >
      <CommandMenuProvider>
        <AppSidebar />
        <SidebarInset className="h-svh min-w-0 overflow-hidden">
          <SiteHeader />
          <div className={fullBleed ? "min-h-0 flex-1" : "min-h-0 flex-1 overflow-y-auto"}>
            <Outlet />
          </div>
        </SidebarInset>
      </CommandMenuProvider>
    </SidebarProvider>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="ideas" element={<IdeasPage />} />
        <Route path="reels" element={<Navigate to="/reels/script" replace />} />
        <Route path="reels/:stage" element={<ReelStagePage />} />
        <Route path="references" element={<ReferencesPage />} />
        <Route path="library" element={<LibraryPage />} />
        <Route path="performance" element={<PerformancePage />} />
        <Route path="playbook" element={<PlaybookPage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

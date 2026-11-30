import { AppSidebar } from "@/components/app/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { UpdateBanner } from "@/components/app/update-banner";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-h-svh">
        <UpdateBanner />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}

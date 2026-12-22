import { redirect } from "next/navigation";

import { AssistantWidget } from "@/components/assistant/AssistantWidget";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AuthProvider } from "@/lib/auth/AuthContext";
import { getAppUserProfile } from "@/lib/auth/profile";
import { getSupabaseAdminClient, getSupabaseServerClient } from "@/lib/supabase/server";

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const devBypass = process.env.NEXT_PUBLIC_DEV_BYPASS_AUTH === "true";

  let user = null;
  let profile = null;
  if (!devBypass) {
    const supabase = await getSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    user = data.user;
    if (!user) {
      redirect("/login");
    }

    const { profile: appProfile } = await getAppUserProfile(supabase, user.id);
    profile = appProfile;

    if (!profile) {
      const admin = getSupabaseAdminClient();
      const { profile: adminProfile } = await getAppUserProfile(admin, user.id);
      profile = adminProfile;
    }
  }

  return (
    <AuthProvider initialUser={user} initialProfile={profile}>
      {/* Shell is exactly one screen tall so only <main> scrolls and the header stays put. */}
      <SidebarProvider className="h-svh">
        <AppSidebar />
        <SidebarInset className="min-h-0 overflow-hidden">
          <SiteHeader />
          {/* Gutter is reserved so a scrollbar showing up mid tab transition never shifts the page. */}
          <main className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]">
            <div className="mx-auto w-full max-w-screen-2xl px-4 py-6 lg:px-6">
              {children}
            </div>
          </main>
        </SidebarInset>
        <AssistantWidget />
      </SidebarProvider>
    </AuthProvider>
  );
}

"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ChevronRight } from "lucide-react";
import { api, getStoredToken, clearStoredTokens, isSessionExpired } from "@/lib/api";
import { ThemeToggle } from "@/components/theme-toggle";
import { AppSidebar } from "@/components/app-sidebar";
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";

export type AuthUser = {
  id: string;
  email: string;
  name?: string;
  role: string;
};

type AuthContextType = {
  user: AuthUser | null;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
});

export function useAuth() {
  return useContext(AuthContext);
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // 1. Immediate check: If session has exceeded absolute 2-hour timeout, log out
    if (isSessionExpired()) {
      clearStoredTokens();
      router.replace("/login?reason=timeout");
      return;
    }

    const token = getStoredToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    api
      .getMe()
      .then((res) => {
        if (!res?.user) {
          router.replace("/login");
          return;
        }

        const email = (res.user.email ?? "").trim().toLowerCase();
        if (!email.endsWith("@inditronics.com")) {
          router.replace("/login?error=unauthorized");
          return;
        }

        // Only developer and admin are permitted
        const role = res.user.role ?? "";
        if (role !== "admin" && role !== "developer") {
          router.replace("/login?error=invalid_role");
          return;
        }

        setUser(res.user);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to load user session:", err);
        if (isSessionExpired()) {
          clearStoredTokens();
          router.replace("/login?reason=timeout");
        } else {
          router.replace("/login");
        }
      });

    // 2. Continuous 2-hour absolute timeout watchdog
    const checkTimeout = () => {
      if (isSessionExpired()) {
        clearStoredTokens();
        router.replace("/login?reason=timeout");
      }
    };

    const interval = setInterval(checkTimeout, 5000); // Check every 5 seconds
    const onVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        checkTimeout();
      }
    };

    window.addEventListener("visibilitychange", onVisibilityOrFocus);
    window.addEventListener("focus", onVisibilityOrFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("visibilitychange", onVisibilityOrFocus);
      window.removeEventListener("focus", onVisibilityOrFocus);
    };
  }, [router]);

  const email = user?.email ?? "";
  const userName =
    user?.name || (email ? email.split("@")[0] : "User");
  const userRole = user?.role ?? null;
  const isAdmin = userRole === "admin";

  const breadcrumbs: { label: string; href?: string }[] = (() => {
    if (pathname === "/dashboard/panel") {
      return [{ label: "Panel Management" }];
    }
    if (pathname.startsWith("/dashboard/panel/demographics")) {
      return [
        { label: "Household Panel", href: "/dashboard/panel" },
        { label: "Demographics" },
      ];
    }
    if (pathname.startsWith("/dashboard/panel/updates")) {
      return [
        { label: "Household Panel", href: "/dashboard/panel" },
        { label: "Panel Updates" },
      ];
    }
    if (pathname.startsWith("/dashboard/panel/viewership")) {
      return [
        { label: "Household Panel", href: "/dashboard/panel" },
        { label: "Viewership" },
      ];
    }
    if (pathname.startsWith("/dashboard/panel/payments")) {
      return [
        { label: "Household Panel", href: "/dashboard/panel" },
        { label: "Household Payments" },
      ];
    }
    if (pathname.startsWith("/dashboard/panel/questionnaire")) {
      return [
        { label: "Household Panel", href: "/dashboard/panel" },
        { label: "Manage Household" },
      ];
    }
    if (pathname.startsWith("/dashboard/users")) {
      return [{ label: "User Management" }];
    }
    return [{ label: "Dashboard" }];
  })();

  return (
    <AuthContext.Provider value={{ user, loading }}>
      <SidebarProvider className="flex min-h-screen flex-col">
        {/* Full-width continuous fixed top navbar */}
        <header className="fixed top-0 left-0 right-0 z-30 flex h-14 w-full shrink-0 items-center justify-between border-b bg-background/95 px-3 backdrop-blur-sm sm:px-4">
          <div className="flex items-center gap-3">
            <SidebarTrigger className="shrink-0" />
            <Separator orientation="vertical" className="h-5" />
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#232738] bg-[#0F111A] p-1 shadow-xs">
              <Image
                src="/indirex-icon.svg"
                alt="Indirex"
                width={20}
                height={20}
                className="object-contain"
              />
            </div>
            <div className="grid text-left leading-tight">
              <span className="truncate text-sm font-semibold tracking-wide">
                Indirex
              </span>
              <span className="truncate text-[11px] text-muted-foreground">
                Household Panel
              </span>
            </div>
            <Separator orientation="vertical" className="hidden h-5 sm:block" />
            <nav
              aria-label="Breadcrumb"
              className="hidden items-center gap-1.5 text-xs sm:flex"
            >
              {breadcrumbs.map((crumb, idx) => (
                <div key={crumb.label} className="flex items-center gap-1.5">
                  {idx > 0 && (
                    <ChevronRight className="size-3.5 text-muted-foreground" />
                  )}
                  {crumb.href ? (
                    <Link
                      href={crumb.href}
                      className="text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {crumb.label}
                    </Link>
                  ) : (
                    <span className="font-medium text-foreground">
                      {crumb.label}
                    </span>
                  )}
                </div>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
          </div>
        </header>

        {/* Sidebar + Main content below navbar */}
        <div className="flex flex-1 pt-14">
          <AppSidebar
            userEmail={email}
            userName={userName}
            isAdmin={isAdmin}
            userRole={userRole}
          />

          <SidebarInset>
            <main className="relative flex-1 bg-muted/30 p-3 sm:p-4 md:p-6">
              <div className="w-full">{children}</div>
            </main>
          </SidebarInset>
        </div>
      </SidebarProvider>
    </AuthContext.Provider>
  );
}


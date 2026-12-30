import { logoutAction } from "@/app/actions/auth";
import { BrandLockup, BrandMark } from "@/components/brand-mark";
import { SidebarNav } from "@/components/sidebar-nav";
import type { SessionUser } from "@/lib/dal";
import { countNewRecoveries } from "@/lib/queries";

export async function AppShell({
  user,
  title,
  children,
  wide = false,
}: {
  user: SessionUser;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const roleLabel =
    user.role === "SUPER_ADMIN"
      ? "Super Admin"
      : user.role === "PROVINCE"
        ? "Province"
        : "Warehouse Admin";
  const newRecoveries = user.role === "SUPER_ADMIN" ? await countNewRecoveries() : 0;
  const items =
    user.role === "SUPER_ADMIN"
      ? [
          { href: "/dashboard", label: "Overview" },
          { href: "/warehouses", label: "Warehouses" },
          { href: "/warehouse-stock-log", label: "Stock change log" },
          { href: "/stock-out", label: "Stock Out" },
          { href: "/recovery", label: "Recovery", badge: newRecoveries },
          { href: "/complaints", label: "Complaints" },
          { href: "/reports", label: "Reports" },
          { href: "/users", label: "Users" },
          { href: "/account/password", label: "Change password" },
        ]
      : user.role === "PROVINCE"
        ? [
            { href: "/province", label: "Receipts" },
            { href: "/account/password", label: "Change password" },
          ]
        : user.setupCompleted
        ? [
            { href: "/dashboard", label: "Overview" },
            { href: "/warehouse", label: "My warehouse" },
            { href: "/stock-out", label: "Stock Out" },
            { href: "/recovery", label: "Recovery" },
            { href: "/complaints", label: "Complaints" },
            { href: "/reports", label: "Reports" },
            { href: "/account/password", label: "Change password" },
          ]
        : [
            { href: "/warehouse/setup", label: "Warehouse setup" },
            { href: "/account/password", label: "Change password" },
          ];

  return (
    <div className="min-h-screen lg:flex">
      <aside className="flex flex-col bg-[radial-gradient(circle_at_top,rgba(60,181,122,0.28),transparent_34%),linear-gradient(165deg,#0f4a38_0%,#0a3328_46%,#051c16_100%)] text-white lg:sticky lg:top-0 lg:h-screen lg:w-72 lg:shrink-0">
        <div className="border-b border-white/10 px-5 py-5">
          <BrandLockup />
        </div>
        <SidebarNav items={items} />
        <div className="mt-auto border-t border-white/10 px-5 py-5">
          <div className="rounded-2xl bg-white/8 p-3">
            <p className="text-sm font-medium">{user.name}</p>
            <p className="text-xs text-white/70">
              {roleLabel}
              {user.warehouseCode ? ` · ${user.warehouseCode}` : ""}
              {user.province ? ` · ${user.province}` : ""}
            </p>
            <form action={logoutAction} className="mt-3">
              <button
                type="submit"
                className="w-full rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/10"
              >
                Sign out
              </button>
            </form>
          </div>
          <p className="mt-4 text-[11px] leading-4 text-white/45">
            © 2026 Ministry of National Food Security & Research, Government of
            Pakistan
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-[#c5e4d0] bg-[linear-gradient(90deg,rgba(232,246,236,0.96),rgba(255,255,255,0.92),rgba(214,237,222,0.96))] px-5 py-4 backdrop-blur lg:px-8">
          <div>
            <p className="text-xs tracking-[0.16em] text-muted uppercase">MNFSR Wheat</p>
            <p className="text-sm font-semibold">{title}</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium">{user.name}</p>
              <p className="text-xs text-muted">{roleLabel}</p>
            </div>
            <BrandMark size={44} priority />
          </div>
        </header>
        <main
          className={`w-full flex-1 px-5 py-7 lg:px-6 ${
            wide ? "max-w-none" : "mx-auto max-w-6xl lg:px-8"
          }`}
        >
          {children}
        </main>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = {
  href: string;
  label: string;
  badge?: number;
};

function NavIcon({ href }: { href: string }) {
  const common = "h-4 w-4";
  if (href.startsWith("/dashboard")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 13h7V4H4v9Zm9 7h7V4h-7v16ZM4 20h7v-5H4v5Z" />
      </svg>
    );
  }
  if (href.startsWith("/warehouse-stock-log")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M5 4h14v16H5V4Z" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  }
  if (href.startsWith("/warehouses") || href.startsWith("/warehouse")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M3 10.5 12 4l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1v-9.5Z" />
      </svg>
    );
  }
  if (href.startsWith("/recovery")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M7 7h10v10H7V7Zm3-3h4v3h-4V4Zm0 16h4v-3h-4v3ZM4 10h3v4H4v-4Zm13 0h3v4h-3v-4Z" />
      </svg>
    );
  }
  if (href.startsWith("/stock-in") || href.startsWith("/stock-out")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M4 7h16v12H4V7Zm4-3h8v3H8V4Zm1 8h6" />
      </svg>
    );
  }
  if (href.startsWith("/complaints")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M5 5h14v10H8l-3 3V5Z" />
      </svg>
    );
  }
  if (href.startsWith("/passco")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M5 4h14v16H5V4Z" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  }
  if (href.startsWith("/reports")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M7 4h7l5 5v11H7V4Z" />
        <path d="M14 4v5h5M9 13h6M9 17h4" />
      </svg>
    );
  }
  if (href.startsWith("/users")) {
    return (
      <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path d="M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm11 8v-1a3.5 3.5 0 0 0-2.5-3.35M16.5 4.2a3.5 3.5 0 0 1 0 6.6" />
      </svg>
    );
  }
  return (
    <svg className={common} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function SidebarNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();

  return (
    <nav className="mt-6 flex flex-1 flex-col gap-1 px-3">
      {items.map((item) => {
        const active =
          pathname === item.href ||
          (item.href !== "/dashboard" && pathname.startsWith(item.href));

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
              active
                ? "bg-[linear-gradient(90deg,rgba(60,181,122,0.55),rgba(255,255,255,0.12))] font-semibold text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.1)]"
                : "text-white/75 hover:bg-white/8 hover:text-white"
            }`}
          >
            <NavIcon href={item.href} />
            <span className="flex-1">{item.label}</span>
            {item.badge && item.badge > 0 ? (
              <span className="min-w-5 rounded-full bg-[#f0b429] px-1.5 py-0.5 text-center text-[11px] font-semibold text-[#3d2a00]">
                {item.badge > 99 ? "99+" : item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}

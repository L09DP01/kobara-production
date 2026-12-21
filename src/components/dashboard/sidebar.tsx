"use client";

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { useEffect } from 'react';
import Link from "next/link";
import { usePathname } from "next/navigation";
import clsx from "clsx";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3, BookOpen, CreditCard, Headphones, KeyRound, FileText,
  LayoutDashboard, LockKeyhole, Menu, Settings, Users, WalletCards, Webhook, X, Link2, Blocks, ShoppingBag,
} from "lucide-react";
import { siteConfig } from "@/config/site";

interface SidebarLink {
  href: string;
  icon: LucideIcon;
  label: string;
  exact?: boolean;
  ownerOnly?: boolean;
  external?: boolean;
  requiresKyc?: boolean;
}

const SIDEBAR_SECTIONS: Array<{ title: string; links: SidebarLink[] }> = [
  { title: "Général", links: [{ href: "/dashboard", icon: LayoutDashboard, label: "Vue d'ensemble", exact: true }] },
  {
    title: "Opérations",
    links: [
      { href: "/payments", icon: CreditCard, label: "Paiements", requiresKyc: true },
      { href: "/payment-links", icon: Link2, label: "Liens de paiement", requiresKyc: true },
      { href: "/customers", icon: Users, label: "Clients", requiresKyc: true },
      { href: "/withdrawals", icon: WalletCards, label: "Retraits", ownerOnly: true, requiresKyc: true },
      { href: "/integrations/shopify", icon: ShoppingBag, label: "Shopify", ownerOnly: true, requiresKyc: true },
    ],
  },
  { title: "Performance", links: [{ href: "/analytics", icon: BarChart3, label: "Analyses", requiresKyc: true }, { href: "/statements", icon: FileText, label: "Relevés", requiresKyc: true }] },
  {
    title: "Développeurs",
    links: [
      { href: "/dashboard/developers", icon: Blocks, label: "Intégration", requiresKyc: true },
      { href: "/dashboard/developers/widgets", icon: WalletCards, label: "Widgets de paiement", requiresKyc: true },
      { href: "/api-keys", icon: KeyRound, label: "Clés API", requiresKyc: true },
      { href: "/webhooks", icon: Webhook, label: "Webhooks", requiresKyc: true },
      { href: "https://docs.kobara.app/docs/quickstart", icon: BookOpen, label: "Documentation", external: true },
    ],
  },
];

function isLinkActive(pathname: string | null, link: SidebarLink) {
  if (link.exact) return pathname === link.href;
  const normalize = (path: string) => path.startsWith('/dashboard/') ? path.slice('/dashboard'.length) : path;
  const current = normalize(pathname ?? '');
  const destination = normalize(link.href);
  if (destination === '/developers' && (current === '/developers/widgets' || current.startsWith('/developers/widgets/'))) return false;
  return current === destination || current.startsWith(destination + '/');
}

export function DesktopSidebar({ userRole = "owner", kycApproved = false, shopifyHidden = false }: { userRole?: string; kycApproved?: boolean; shopifyHidden?: boolean }) {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-[#223047] bg-[#091321] text-slate-300 lg:flex">
      <SidebarContent pathname={pathname} onClose={() => {}} userRole={userRole} kycApproved={kycApproved} shopifyHidden={shopifyHidden} />
    </aside>
  );
}

export function MobileSidebar({ isOpen, onClose, userRole = "owner", kycApproved = false, shopifyHidden = false }: { isOpen: boolean; onClose: () => void; userRole?: string; kycApproved?: boolean; shopifyHidden?: boolean }) {
  const pathname = usePathname();
  useEffect(() => {
    if (!isOpen) return;
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) onClose(); };
    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, [isOpen, onClose]);
  return (
    <DialogPrimitive.Root open={isOpen} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/65 backdrop-blur-[2px] lg:hidden" />
      <DialogPrimitive.Content
        id="dashboard-mobile-menu"
        aria-describedby={undefined}
        onCloseAutoFocus={event => { event.preventDefault(); document.getElementById('dashboard-menu-trigger')?.focus(); }}
        className="fixed inset-y-0 left-0 z-50 flex h-[100dvh] w-72 max-w-[88vw] flex-col overflow-hidden border-r border-[#223047] bg-[#091321] text-slate-300 shadow-2xl lg:hidden"
      >
        <DialogPrimitive.Title className="sr-only">Menu du dashboard</DialogPrimitive.Title>
        <SidebarContent pathname={pathname} onClose={onClose} userRole={userRole} kycApproved={kycApproved} shopifyHidden={shopifyHidden} />
      </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function MobileBottomNav({ onOpenMore, userRole = "owner", kycApproved = false }: { onOpenMore: () => void; userRole?: string; kycApproved?: boolean }) {
  const pathname = usePathname();
  const items: SidebarLink[] = [
    { href: "/dashboard", icon: LayoutDashboard, label: "Accueil", exact: true },
    { href: "/payments", icon: CreditCard, label: "Paiements", requiresKyc: true },
    { href: "/payment-links", icon: Link2, label: "Liens", requiresKyc: true },
    userRole === "owner" ? { href: "/withdrawals", icon: WalletCards, label: "Retraits", requiresKyc: true } : { href: "/api-keys", icon: KeyRound, label: "API", requiresKyc: true },
  ];

  return (
    <nav data-navigation-material className="fixed inset-x-0 bottom-0 z-30 grid h-[calc(72px+env(safe-area-inset-bottom))] grid-cols-5 border-t border-[#223047] bg-[#091321]/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Navigation principale">
      {items.map((item) => {
        const active = isLinkActive(pathname, item);
        const Icon = item.icon;
        if (item.requiresKyc && !kycApproved) {
          return (
            <span key={item.href} aria-disabled="true" className="flex min-w-0 flex-col items-center justify-center gap-1 text-[10px] font-semibold text-slate-700">
              <LockKeyhole className="h-5 w-5" aria-hidden="true" />
              <span className="max-w-full truncate">{item.label}</span>
            </span>
          );
        }
        return (
          <Link key={item.href} href={item.href} aria-current={active ? 'page' : undefined} className={clsx("flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors duration-150", active ? "text-orange-400" : "text-slate-400 hover:text-slate-200")}>
            <Icon className="h-5 w-5" aria-hidden="true" />
            <span className="max-w-full truncate">{item.label}</span>
          </Link>
        );
      })}
      <button type="button" onClick={onOpenMore} className="flex min-w-0 flex-col items-center justify-center gap-1 text-[11px] font-semibold text-slate-400 transition-colors duration-150 hover:text-slate-200" aria-label="Ouvrir le menu complet" aria-haspopup="dialog" aria-controls="dashboard-mobile-menu">
        <Menu className="h-5 w-5" aria-hidden="true" />
        <span>Plus</span>
      </button>
    </nav>
  );
}

function SidebarContent({ pathname, onClose, userRole, kycApproved, shopifyHidden }: { pathname: string | null; onClose: () => void; userRole: string; kycApproved: boolean; shopifyHidden: boolean }) {
  return (
    <>
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#223047] px-5">
        <a href={siteConfig.url} className="flex items-center" aria-label="Accueil Kobara">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo2.png" alt="Kobara" className="h-auto w-28 object-contain" />
        </a>
        <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 transition-colors duration-150 hover:bg-white/5 hover:text-white lg:hidden" aria-label="Fermer le menu">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="scrollbar-hide flex-1 space-y-5 overflow-y-auto px-3 py-5" aria-label="Menu du dashboard">
        {SIDEBAR_SECTIONS.map((section) => {
          const visibleLinks = section.links.filter((link) =>
            (!link.ownerOnly || userRole === "owner") && (!shopifyHidden || link.href !== "/integrations/shopify"));
          if (visibleLinks.length === 0) return null;
          return (
            <section key={section.title}>
              <h2 className="mb-2 px-3 text-[11px] font-bold uppercase text-slate-400">{section.title}</h2>
              <div className="space-y-1">
                {visibleLinks.map((link) => {
                  const active = !link.external && isLinkActive(pathname, link);
                  const Icon = link.icon;
                  if (link.requiresKyc && !kycApproved) {
                    return (
                      <span key={link.href} aria-disabled="true" className="flex min-h-11 cursor-not-allowed items-center gap-3 rounded-md px-3 text-sm font-semibold text-slate-700">
                        <Icon className="h-[18px] w-[18px] shrink-0" />
                        <span>{link.label}</span>
                        <LockKeyhole className="ml-auto h-4 w-4" aria-hidden="true" />
                      </span>
                    );
                  }
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      aria-current={active ? 'page' : undefined}
                      onClick={onClose}
                      target={link.external ? "_blank" : undefined}
                      rel={link.external ? "noreferrer" : undefined}
                      className={clsx("group flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold transition-colors duration-150", active ? "bg-orange-500/12 text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-100")}
                    >
                      <Icon className={clsx("h-[18px] w-[18px] shrink-0", active ? "text-orange-400" : "text-slate-500 group-hover:text-slate-300")} />
                      {link.href === '/dashboard' ? <>
                        <span className="lg:hidden">Accueil</span>
                        <span className="hidden lg:inline">{link.label}</span>
                      </> : <span>{link.label}</span>}
                      {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-orange-400" aria-hidden="true" />}
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-[#223047] p-3">
        <Link href="/settings" onClick={onClose} className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold text-slate-400 transition-colors duration-150 hover:bg-white/5 hover:text-white">
          <Settings className="h-[18px] w-[18px]" /><span>Paramètres</span>
        </Link>
        <Link href="/support" onClick={onClose} className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-semibold text-slate-400 transition-colors duration-150 hover:bg-white/5 hover:text-white">
          <Headphones className="h-[18px] w-[18px]" /><span>Support client</span>
        </Link>
      </div>
    </>
  );
}

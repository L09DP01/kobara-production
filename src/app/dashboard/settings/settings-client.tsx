'use client'

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ProfileSettings } from './components/ProfileSettings';
import { SecuritySettings } from './components/SecuritySettings';
import { NotificationSettings } from './components/NotificationSettings';
import { TeamSettings } from './components/TeamSettings';
import { PayoutSettings } from './components/PayoutSettings';
import { PaymentMethodsSettings } from './components/PaymentMethodsSettings';
import { Store, CreditCard, Shield, Bell, Users, Settings as SettingsIcon, WalletCards, BadgeCheck } from 'lucide-react';
import type { MerchantPaymentMethodState } from '@/lib/server/payments/merchant-payment-methods';

type Tab = 'profile' | 'paymentMethods' | 'payouts' | 'security' | 'notifications' | 'team';

export function SettingsClient({ user, merchant, settings, members, paymentMethods, userRole = 'owner', initialTab, kycApproved = false }: { user: any, merchant: any, settings: any, members: any[], paymentMethods: MerchantPaymentMethodState, userRole?: string, initialTab?: string, kycApproved?: boolean }) {
  const validTabs: Tab[] = ['profile', 'paymentMethods', 'payouts', 'security', 'notifications', 'team'];
  const requestedTab = validTabs.includes(initialTab as Tab) ? initialTab as Tab : 'profile';
  const restrictedTab = (!kycApproved && !['profile', 'security', 'notifications'].includes(requestedTab)) || (userRole !== 'owner' && ['paymentMethods', 'payouts', 'security'].includes(requestedTab));
  const [activeTab, setActiveTab] = useState<Tab>(restrictedTab ? 'profile' : requestedTab);
  const navigation = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = navigation.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!nav || !active) return;
    const bounds = nav.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.left < bounds.left) nav.scrollLeft += item.left - bounds.left;
    if (item.right > bounds.right) nav.scrollLeft += item.right - bounds.right;
  }, [activeTab]);
  useEffect(() => {
    setActiveTab(restrictedTab ? 'profile' : requestedTab);
  }, [requestedTab, restrictedTab]);

  const tabs: { id: Tab, label: string, icon: any, desc: string, ownerOnly?: boolean }[] = [
    { id: 'profile', label: 'Profil Entreprise', icon: Store, desc: 'Logo, nom, adresse' },
    { id: 'paymentMethods', label: 'Moyens de paiement', icon: WalletCards, desc: 'Options proposées aux clients', ownerOnly: true },
    { id: 'payouts', label: 'Comptes de Retrait', icon: CreditCard, desc: 'MonCash, banques', ownerOnly: true },
    { id: 'security', label: 'Sécurité du compte', icon: Shield, desc: 'Passkeys, 2FA et sessions de tous vos business', ownerOnly: true },
    { id: 'notifications', label: 'Notifications', icon: Bell, desc: 'Email, push, alertes' },
    { id: 'team', label: "Membres d'équipe", icon: Users, desc: 'Rôles et accès' },
  ];

  const visibleTabs = tabs.filter(t => t.id === 'profile' || (['notifications', 'security'].includes(t.id) && userRole === 'owner') || (kycApproved && (!t.ownerOnly || userRole === 'owner')));

  return (
    <div className="max-w-7xl mx-auto w-full min-w-0 space-y-8 pb-16 animate-in fade-in duration-300">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#1E2A38]">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 shrink-0 rounded-2xl bg-[#FF4A1C]/10 border border-[#FF4A1C]/20 flex items-center justify-center text-[#FF4A1C] shadow-[0_0_20px_rgba(255,74,28,0.15)]">
            <SettingsIcon className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-3xl font-black text-white tracking-tight">Paramètres</h1>
            <p className="text-slate-400 text-sm mt-1">
              Le profil et les paiements concernent ce business. La sécurité, les sessions et Telegram sont communs à votre compte.
            </p>
          </div>
        </div>

        {/* Quick status pill */}
        <div className="flex flex-wrap items-center gap-2 self-start sm:justify-end">
          {userRole === 'owner' && (
            <>
              <Link href="/kyc" className="flex min-h-9 items-center gap-2 rounded-lg border border-[#1E2A38] bg-[#07111F] px-3 text-xs font-semibold text-slate-300 hover:border-slate-600 hover:text-white">
                <BadgeCheck className="h-4 w-4" /> Vérification
              </Link>
            </>
          )}
          <div className="flex min-h-9 items-center gap-2 rounded-lg border border-[#1E2A38] bg-[#07111F] px-3 text-xs font-semibold text-slate-300">
            <span className="h-2 w-2 rounded-full bg-[#27C93F]" />
            <span>{merchant?.business_name || 'Marchand Kobara'}</span>
          </div>
        </div>
      </div>

      <div className="min-w-0 space-y-6">
          <nav ref={navigation} aria-label="Sections des paramètres" className="flex min-w-0 max-w-full flex-row flex-nowrap gap-2 overflow-x-auto overscroll-x-contain p-1 pb-2">
            {visibleTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'true' : undefined}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex h-11 w-max flex-none items-center gap-2.5 whitespace-nowrap rounded-lg border px-4 text-xs font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-400 ${
                    isActive
                      ? 'bg-[#FF4A1C] text-white border-[#FF4A1C] shadow-[0_0_15px_rgba(255,74,28,0.3)]'
                      : 'bg-[#07111F] text-slate-400 border-[#1E2A38] hover:text-white hover:border-slate-700'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

        {/* Main Component Area */}
        <div className="min-w-0 space-y-6">
          {activeTab === 'profile' && <ProfileSettings user={user} merchant={merchant} />}
          {activeTab === 'paymentMethods' && <PaymentMethodsSettings initialState={paymentMethods} />}
          {activeTab === 'payouts' && <PayoutSettings settings={settings} />}
          {activeTab === 'security' && <SecuritySettings user={user} settings={settings} />}
          {activeTab === 'notifications' && <NotificationSettings settings={settings} />}
          {activeTab === 'team' && <TeamSettings members={members} userRole={userRole} />}
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { PublicHeader } from "@/components/marketing/PublicNavigation";
import { Footer } from "@/components/landing/Footer";
import { guideLinks, type Guide } from "@/lib/seo-content";
import { languageAlternates } from "@/lib/seo-languages";
import { CodeBlock } from "./CodeBlock";
import { FaqSection } from "./FaqSection";

const origin = "https://kobara.app";

export function guideMetadata(guide: Guide): Metadata {
  const url = origin + "/" + guide.slug;
  return {
    title: { absolute: guide.title }, description: guide.description,
    alternates: { canonical: url, languages: languageAlternates(url) },
    openGraph: { type: "website", title: guide.title, description: guide.description, url, locale: "fr_HT" },
  };
}

export function examples(provider: Guide["provider"]) {
  const body = JSON.stringify({ amount: 750, currency: "HTG", provider, description: "Commande exemple", metadata: { order_id: "CMD-1042" } });
  const node = [
    'const key = process.env.KOBARA_API_KEY;',
    'if (!key) throw new Error("Configuration API manquante");',
    'const response = await fetch("https://api.kobara.app/v1/payments", {',
    '  method: "POST",',
    '  headers: { Authorization: "Bearer " + key, "Content-Type": "application/json",',
    '    "Idempotency-Key": "CMD-1042-attempt-1" },',
    '  body: JSON.stringify(' + JSON.stringify(JSON.parse(body), null, 2) + ')',
    '});',
    'const result = await response.json();',
    'if (!response.ok || !result.data?.payment_url) throw new Error("Création impossible");',
    '// Stocker result.data.id avec la commande avant de rediriger le client.',
    'console.log(result.data.payment_url);',
  ].join("\n");
  const curl = [
    'curl https://api.kobara.app/v1/payments \\',
    '  -X POST \\',
    '  -H "Authorization: Bearer ${KOBARA_API_KEY}" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "Idempotency-Key: CMD-1042-attempt-1" \\',
    "  -d '" + body + "'",
  ].join("\n");
  return { node, curl };
}

export function SeoGuide({ guide }: { guide: Guide }) {
  const code = examples(guide.provider);
  return (
    <main className="kobara-public min-h-screen bg-[#FCF7F4] text-[#10131D]">
      <PublicHeader />
      <article>
        <header className="border-b border-[#DDD7D3] bg-[#F4F7FA]">
          <div className="mx-auto max-w-4xl px-5 py-16 sm:px-8 sm:py-24">
            <p className="text-sm font-bold text-[#B73F1D]">Guides de paiement Kobara</p>
            <h1 className="mt-5 text-4xl font-semibold leading-tight sm:text-6xl">{guide.h1}</h1>
            <p className="mt-6 text-lg leading-8 text-[#5C5E66]">{guide.intro}</p>
            <Link href="/register" className="mt-7 inline-flex rounded-md bg-[#F45D2C] px-5 py-3 font-semibold">Obtenir une clé de test gratuite</Link>
          </div>
        </header>
        <div className="mx-auto max-w-4xl space-y-12 px-5 py-14 sm:px-8">
          {guide.sections.slice(0, 3).map(section => <GuideSection key={section.title} section={section} />)}
          <section className="space-y-5">
            <h2 className="text-3xl font-semibold">Exemples de code</h2>
            <p className="leading-7 text-[#5C5E66]">Exécutez ces exemples côté serveur. Remplacez la référence de démonstration par celle de votre tentative et conservez-la lors des reprises. Le montant doit venir de votre commande, pas d’un champ libre du navigateur.</p>
            <CodeBlock language="Node.js" code={code.node} />
            <CodeBlock language="cURL" code={code.curl} />
          </section>
          {guide.sections.slice(3).map(section => <GuideSection key={section.title} section={section} />)}
          {guide.provider === "moncash" && <section className="space-y-4">
            <h2 className="text-3xl font-semibold">Comparer les intégrations</h2>
            <div className="overflow-x-auto"><table className="w-full text-left text-sm">
              <thead><tr><th className="p-3">Sujet</th><th className="p-3">Direct fournisseur</th><th className="p-3">Via Kobara</th></tr></thead>
              <tbody>{[
                ["Délai", "Selon accès et intégration", "Selon activation et intégration"],
                ["Sandbox", "Selon contrat fournisseur", "Environnement de test Kobara"],
                ["Webhooks", "Contrat du fournisseur", "Événements signés Kobara"],
                ["Réconciliation", "À organiser avec le fournisseur", "Références et dashboard Kobara"],
                ["Support", "Canal du fournisseur", "Support Kobara pour la passerelle"],
                ["Autres moyens", "Intégrations distinctes selon contrat", "NatCash et carte si activés"],
              ].map(row => <tr key={row[0]} className="border-t border-[#DDD7D3]">{row.map(cell => <td key={cell} className="p-3">{cell}</td>)}</tr>)}</tbody>
            </table></div>
          </section>}
          {guide.provider === "card" && <section className="space-y-4">
            <h2 className="text-3xl font-semibold">Comparer les solutions de paiement</h2>
            <div className="overflow-x-auto"><table className="w-full text-left text-sm">
              <thead><tr><th className="p-3">Solution</th><th className="p-3">Usage</th><th className="p-3">À vérifier</th></tr></thead>
              <tbody>{[
                ["Kobara", "Passerelle et checkout marchand", "Activation carte et devise du compte"],
                ["Stripe en direct", "Intégration auprès de Stripe", "Disponibilité du pays et éligibilité"],
                ["MonCash / NatCash", "Paiements mobiles locaux", "Compte et parcours du fournisseur"],
              ].map(row => <tr key={row[0]} className="border-t border-[#DDD7D3]">{row.map(cell => <td key={cell} className="p-3">{cell}</td>)}</tr>)}</tbody>
            </table></div>
          </section>}
          <FaqSection items={guide.faq} />
          <section className="space-y-4">
            <h2 className="text-3xl font-semibold">À lire aussi</h2>
            <ul className="space-y-2 text-[#A63B1D] underline">
              {guideLinks.filter(link => link.href !== "/" + guide.slug).map(link => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}
              <li><Link href="https://docs.kobara.app/docs/quickstart">Démarrage rapide de l’API</Link></li>
              <li><Link href="https://docs.kobara.app/docs/webhooks">Vérifier les signatures webhook</Link></li>
            </ul>
          </section>
          <section className="border-t border-[#DDD7D3] pt-8">
            <h2 className="text-3xl font-semibold">Commencez avec une clé de test gratuite</h2>
            <p className="mt-3 leading-7 text-[#5C5E66]">Créez votre compte, configurez votre environnement et vérifiez le parcours avant d’activer les paiements réels.</p>
            <Link href="/register" className="mt-5 inline-flex rounded-md bg-[#F45D2C] px-5 py-3 font-semibold">Obtenir une clé de test gratuite</Link>
          </section>
        </div>
      </article>
      <Footer />
    </main>
  );
}

function GuideSection({ section }: { section: Guide["sections"][number] }) {
  return <section className="space-y-4">
    <h2 className="text-3xl font-semibold">{section.title}</h2>
    {section.paragraphs.map(p => <p key={p} className="leading-8 text-[#41454E]">{p}</p>)}
  </section>;
}

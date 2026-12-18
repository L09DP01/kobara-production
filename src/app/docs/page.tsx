import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock } from "@/components/seo/CodeBlock";
import { examples } from "@/components/seo/SeoGuide";
import { languageAlternates } from "@/lib/seo-languages";
import { docsOverview } from "@/lib/seo-docs-overview";
import { FaqSection } from "@/components/seo/FaqSection";

export const metadata: Metadata = {
  title: { absolute: "Documentation API de paiement Haïti | Kobara" },
  description: "Créez des paiements Kobara, configurez les webhooks et consultez les exemples Node.js, PHP et Python pour votre intégration.",
  alternates: { canonical: "https://docs.kobara.app/docs", languages: languageAlternates("https://docs.kobara.app/docs") },
  openGraph: { title: "Documentation API de paiement Haïti | Kobara", url: "https://docs.kobara.app/docs", type: "website" },
};

const links = [
  ["Démarrage rapide", "quickstart"], ["Authentification", "authentication"], ["Clés API", "api-keys"],
  ["Créer un paiement", "payments"], ["Webhooks et signatures", "webhooks"], ["Erreurs API", "errors"],
  ["Environnement de test", "quickstart"], ["Node.js", "nodejs"], ["PHP", "php"], ["Python", "python"],
  ["MonCash", "moncash-api"], ["NatCash", "natcash-api"],
];

export default function DocsIndexPage() {
  return <main className="min-h-screen bg-[#07111F] text-[#e5edf7]">
    <div className="mx-auto max-w-4xl space-y-10 px-5 py-16 sm:px-8">
      <header className="space-y-4">
        <p className="text-sm font-semibold text-orange-400">Kobara Developer</p>
        <h1 className="text-4xl font-semibold sm:text-5xl">Documentation API de paiement en Haïti</h1>
        <p className="text-lg leading-8 text-slate-300">Créez une demande depuis votre serveur, ouvrez le checkout retourné et confirmez la commande grâce à un webhook signé.</p>
      </header>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Parcours de l’intégration</h2>
        <p className="leading-7 text-slate-300">Utilisez une clé secrète autorisée à créer des paiements. Le navigateur ne doit jamais recevoir cette clé. Séparez les environnements de test et de production, et conservez le secret de chaque endpoint webhook côté serveur.</p>
        <p className="leading-7 text-slate-300">La requête POST /v1/payments retourne notamment un identifiant et une URL de paiement. Stockez l’identifiant avec votre commande, puis ouvrez l’URL retournée. Les états comprennent notamment pending, succeeded, failed, expired et refunded. Le retour du navigateur ne remplace pas la confirmation signée.</p>
        <p className="leading-7 text-slate-300">En cas d’interruption, réutilisez la même clé d’idempotence et le même corps pour la même tentative. En cas de conflit, vérifiez l’état de l’opération avant de créer une nouvelle demande. Traitez les événements répétés sans appliquer deux fois la même action.</p>
        <CodeBlock language="Node.js" code={examples("natcash").node} />
      </section>
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Références et langages</h2>
        <ul className="grid gap-3 sm:grid-cols-2">{links.map(([label, slug]) => <li key={label}><Link href={"/docs/" + slug} className="block rounded-md border border-slate-700 p-4 text-orange-400 hover:border-orange-400">{label}</Link></li>)}</ul>
      </section>
      {docsOverview.map(section => <section key={section.title} className="space-y-3">
        <h2 className="text-2xl font-semibold">{section.title}</h2>
        <p className="leading-7 text-slate-300">{section.text}</p>
      </section>)}
      <FaqSection items={[
        { question: "Puis-je utiliser ma clé dans le navigateur ?", answer: "Non. La création de paiements doit être effectuée depuis votre serveur avec une clé conservée dans son environnement." },
        { question: "Une redirection confirme-t-elle le paiement ?", answer: "Non. Vérifiez la notification signée et rapprochez-la de votre commande." },
        { question: "Comment reprendre une création interrompue ?", answer: "Réutilisez la même clé d’idempotence et le même corps pour la même tentative." },
      ]} />
      <Link href="https://kobara.app/register" className="inline-flex rounded-md bg-orange-500 px-5 py-3 font-semibold text-white">Obtenir une clé de test gratuite</Link>
    </div>
  </main>;
}

import Link from "next/link";
import { guideLinks } from "@/lib/seo-content";
import { FaqSection } from "./FaqSection";
import { CodeBlock } from "./CodeBlock";
import { examples } from "./SeoGuide";
import {Snowflake} from 'lucide-react';
import {HOME_SEASON} from '@/config/home-season';

export function HomeSeoContent() {
  return <section id="payment-integration-guides" aria-labelledby="payment-integration-title" className="relative border-b border-[#D9DDE2] bg-[#F4F7FA]">
    <div className="relative mx-auto max-w-[1200px] space-y-12 px-5 py-16 sm:px-8 sm:py-20">
      <div className="max-w-3xl space-y-4">
        <div className="flex items-start gap-3">
          <h2 id="payment-integration-title" className="text-3xl font-semibold leading-tight text-[#10131D]">Choisir un moyen de paiement en Haïti</h2>
          {HOME_SEASON==='christmas'&&<Snowflake aria-hidden="true" className="mt-1 h-7 w-7 shrink-0 text-[#7A9BAA]"/>}
        </div>
        <p className="leading-8 text-[#41454E]">Kobara relie votre boutique à un checkout de paiement. Vous pouvez partager un lien depuis votre dashboard ou créer une demande depuis votre serveur. Dans les deux cas, le client utilise un moyen activé pour votre compte. La disponibilité des cartes dépend notamment de la configuration et de l’approbation du compte USD.</p>
        <p className="leading-8 text-[#41454E]">Pour une intégration API, gardez les clés sur votre serveur. Créez une demande avec le montant de la commande, conservez l’identifiant retourné et ouvrez le lien de checkout. La confirmation doit être traitée côté serveur avec un webhook signé, même si le client ferme sa page avant de revenir à la boutique.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {guideLinks.map(({ href, label }) => <Link key={href} href={href} className="rounded-md border border-[#D9DDE2] bg-white/80 p-5 font-semibold text-[#10131D] transition-colors hover:border-[#F45D2C] hover:text-[#C74019] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F45D2C]">{label} <span aria-hidden>→</span></Link>)}
      </div>
      <div className="max-w-3xl space-y-4">
        <h2 className="text-3xl font-semibold">Créer une demande depuis votre serveur</h2>
        <p className="leading-8 text-[#41454E]">Cet exemple utilise une référence de démonstration. En production, calculez le montant depuis votre commande et utilisez une clé d’idempotence stable pour chaque tentative. Vous pouvez demander un checkout unifié avec le fournisseur kobara ou présélectionner un moyen activé.</p>
        <CodeBlock language="Node.js" code={examples("natcash").node} />
        <Link className="text-[#A63B1D] underline" href="https://docs.kobara.app/docs/quickstart">Lire le démarrage rapide</Link>
      </div>
      <FaqSection items={[
        { question: "Quels moyens puis-je proposer ?", answer: "MonCash, NatCash et les cartes dépendent de l’activation et de l’éligibilité du compte marchand." },
        { question: "Comment recevoir une confirmation ?", answer: "Configurez un webhook et vérifiez sa signature côté serveur avant de confirmer la commande." },
        { question: "Faut-il développer un checkout ?", answer: "Non. Kobara propose un checkout hébergé et des liens de paiement. L’API permet d’automatiser la création des demandes." },
      ]} />
      <div className="flex flex-wrap gap-4">
        <Link href="/blog/comment-integrer-moncash-api" className="text-[#A63B1D] underline">Tutoriel MonCash</Link>
        <Link href="/blog/comment-integrer-natcash-api" className="text-[#A63B1D] underline">Tutoriel NatCash</Link>
        <Link href="/blog/moncash-vs-natcash-vs-stripe" className="text-[#A63B1D] underline">Comparer les parcours</Link>
      </div>
    </div>
  </section>;
}

import { auth } from "@/auth";
import { DocsClient } from "../docs-client";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { DOC_SLUGS, getDocContent } from "@/content/docs/generated";

const docDescriptions: Record<string, string> = {
  'moncash-api': 'Intégrez MonCash à votre site en Haïti avec Kobara : création en HTG, redirection et confirmation par webhook signé.',
  'natcash-api': 'Acceptez NatCash en Haïti via Kobara : exemple de paiement en HTG, checkout NatCash et confirmation serveur.',
};

export const dynamicParams = false;

export function generateStaticParams() {
  return DOC_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata(props: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const resolvedParams = await props.params;
  const titleMap: Record<string, string> = {
    quickstart: 'Démarrage rapide de l’API Kobara',
    'hosted-checkout': 'Checkout hébergé unifié Kobara',
    'direct-card': 'Intégrer le widget carte Kobara',
    'custom-payment-button': 'White Label sans widget : boutons de paiement personnalisés',
    'payment-availability': 'Disponibilité des moyens de paiement et des portefeuilles',
    paypal: 'Accepter PayPal avec Kobara',
    'payment-environments': 'Sandbox, production et frais carte Kobara',
    'payment-sdk': 'White Label avec modale de paiement Kobara',
    'moncash-api': 'API MonCash en Haïti : accepter des paiements avec Kobara',
    'natcash-api': 'API NatCash en Haïti : accepter des paiements avec Kobara',
    'authentication': 'Authentification API MonCash et API NatCash',
    'api-keys': 'API Keys Management',
    'javascript-sdk': 'JavaScript SDK',
    'nodejs-sdk': 'Node.js SDK',
    'python-sdk': 'Python SDK',
    'php-sdk': 'PHP SDK',
    'wordpress-plugin': 'WordPress Plugin',
    payments: 'Créer et consulter des paiements avec l’API Kobara',
    'payment-links': 'Payment Links API',
    'webhooks': 'Webhooks Integration',
    'withdrawals': 'Withdrawals API',
    'errors': 'API Errors',
    'metadata': 'Metadata Expansion',
    'ai-integration': 'AI Integration'
  };

  const title = titleMap[resolvedParams.slug] || 'Documentation';
  return {
    title,
    description: docDescriptions[resolvedParams.slug] ?? `${title} : guide développeur de Kobara.`,
    alternates: { canonical: `https://docs.kobara.app/docs/${resolvedParams.slug}` },
  };
}

export default async function DocsDocPage(props: { params: Promise<{ slug: string }> }) {
  const session = await auth();
  const isAuthenticated = !!session?.user;
  const resolvedParams = await props.params;
  const { slug } = resolvedParams;
  const markdownContent = getDocContent(slug);

  if (!markdownContent) return notFound();

  return (
    <div className="min-h-[100dvh] bg-background">
      <DocsClient 
        isAuthenticated={isAuthenticated}
        markdownContent={markdownContent}
        currentSlug={slug}
      />
    </div>
  );
}

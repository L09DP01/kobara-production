import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { PublicHeader } from "@/components/marketing/PublicNavigation";
import { Footer } from "@/components/landing/Footer";
import { CodeBlock } from "@/components/seo/CodeBlock";
import { FaqSection } from "@/components/seo/FaqSection";
import { examples } from "@/components/seo/SeoGuide";
import { articles } from "@/lib/seo-articles";
import { articleDetails } from "@/lib/seo-article-details";
import { guides, guideLinks } from "@/lib/seo-content";

export const dynamicParams = false;
export function generateStaticParams() { return Object.keys(articles).map(slug => ({ slug })); }

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const article = articles[slug];
  if (!article) return {};
  const url = "https://kobara.app/blog/" + slug;
  return {
    title: { absolute: article.title + " | Kobara" }, description: article.description,
    alternates: { canonical: url, languages: { "fr-HT": url, "x-default": url } },
    openGraph: { type: "article", title: article.title, description: article.description, url,
      publishedTime: article.published, modifiedTime: article.updated, authors: ["Kobara"] },
  };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const article = articles[slug];
  if (!article) notFound();
  const provider = slug === "comment-integrer-moncash-api" ? "moncash" : slug === "comment-integrer-natcash-api" ? "natcash" : "card";
  const url = "https://kobara.app/blog/" + slug;
  const json = { "@context": "https://schema.org", "@type": "Article", headline: article.title,
    description: article.description, datePublished: article.published, dateModified: article.updated,
    author: { "@type": "Organization", name: "Kobara", url: "https://kobara.app" },
    mainEntityOfPage: url };
  return <main className="kobara-public min-h-screen bg-[#FCF7F4] text-[#10131D]">
    <PublicHeader />
    <article className="mx-auto max-w-4xl space-y-10 px-5 py-16 sm:px-8">
      <header className="space-y-5">
        <p className="text-sm font-semibold text-[#B73F1D]">Journal Kobara</p>
        <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">{article.title}</h1>
        <p className="text-sm text-[#5C5E66]">Par Kobara · Publié le <time dateTime={article.published}>{article.published}</time> · Mis à jour le <time dateTime={article.updated}>{article.updated}</time></p>
        <p className="text-lg leading-8">{article.intro}</p>
      </header>
      {[...article.sections, ...(articleDetails[slug] || [])].map(section => <section key={section.title} className="space-y-4">
        <h2 className="text-2xl font-semibold">{section.title}</h2>
        {section.paragraphs.map(p => <p key={p} className="leading-8 text-[#41454E]">{p}</p>)}
      </section>)}
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Exemple de création côté serveur</h2>
        <p className="leading-7 text-[#41454E]">Remplacez la référence de démonstration par la clé stable de votre tentative. Le montant est un exemple, pas une limite commerciale.</p>
        <CodeBlock language="Node.js" code={examples(provider).node} />
      </section>
      <FaqSection items={guides[provider === "moncash" ? "api-moncash" : provider === "natcash" ? "api-natcash" : "paiement-par-carte-haiti"].faq.slice(0, 3)} />
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">À lire aussi</h2>
        <ul className="space-y-2 text-[#A63B1D] underline">
          {guideLinks.map(link => <li key={link.href}><Link href={link.href}>{link.label}</Link></li>)}
          <li><Link href="https://docs.kobara.app/docs/quickstart">Documentation Kobara</Link></li>
        </ul>
      </section>
      <Link href="/register" className="inline-flex rounded-md bg-[#F45D2C] px-5 py-3 font-semibold">Obtenir une clé de test gratuite</Link>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, "\\u003c") }} />
    </article>
    <Footer />
  </main>;
}

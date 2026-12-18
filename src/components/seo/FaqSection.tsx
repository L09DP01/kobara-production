export type FaqItem = { question: string; answer: string };

export function FaqSection({ items }: { items: FaqItem[] }) {
  const json = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ question, answer }) => ({
      "@type": "Question", name: question,
      acceptedAnswer: { "@type": "Answer", text: answer },
    })),
  };
  return (
    <section className="space-y-6">
      <h2 className="text-3xl font-semibold">Questions fréquentes</h2>
      {items.map(({ question, answer }) => (
        <div key={question} className="border-b border-[#DDD7D3] pb-5">
          <h3 className="text-lg font-semibold">{question}</h3>
          <p className="mt-2 leading-7 text-[#5C5E66]">{answer}</p>
        </div>
      ))}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, "\\u003c") }} />
    </section>
  );
}

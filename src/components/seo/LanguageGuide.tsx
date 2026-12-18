import type { Metadata } from "next";
import Link from "next/link";
import { CodeBlock } from "./CodeBlock";
import { languageAlternates } from "@/lib/seo-languages";

type Language = "nodejs" | "php" | "python";
const names = { nodejs: "Node.js", php: "PHP", python: "Python" };
const snippets: Record<Language, string> = {
  nodejs: [
    'const key = process.env.KOBARA_API_KEY;',
    'if (!key) throw new Error("Clé API manquante");',
    'const response = await fetch("https://api.kobara.app/v1/payments", {',
    '  method: "POST",',
    '  headers: { Authorization: "Bearer " + key, "Content-Type": "application/json",',
    '    "Idempotency-Key": "order-1042-attempt-1" },',
    '  body: JSON.stringify({ amount: 750, currency: "HTG", provider: "moncash" })',
    '});',
    'const result = await response.json();',
    'if (!response.ok) throw new Error("Création impossible");',
    'console.log(result.data.id, result.data.payment_url);',
  ].join("\n"),
  php: [
    '<?php',
    '$key = getenv("KOBARA_API_KEY");',
    'if (!$key) throw new RuntimeException("Clé API manquante");',
    '$ch = curl_init("https://api.kobara.app/v1/payments");',
    'curl_setopt_array($ch, [',
    '  CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,',
    '  CURLOPT_HTTPHEADER => ["Authorization: Bearer $key", "Content-Type: application/json",',
    '    "Idempotency-Key: order-1042-attempt-1"],',
    '  CURLOPT_POSTFIELDS => json_encode(["amount" => 750, "currency" => "HTG", "provider" => "moncash"]),',
    ']);',
    '$body = curl_exec($ch);',
    '$status = curl_getinfo($ch, CURLINFO_HTTP_CODE);',
    'if ($body === false || $status < 200 || $status >= 300) throw new RuntimeException("Création impossible");',
    '$result = json_decode($body, true, 512, JSON_THROW_ON_ERROR);',
    '// Stocker $result["data"]["id"] avant la redirection.',
  ].join("\n"),
  python: [
    'import json, os, urllib.request',
    'key = os.environ["KOBARA_API_KEY"]',
    'body = json.dumps({"amount": 750, "currency": "HTG", "provider": "moncash"}).encode()',
    'request = urllib.request.Request("https://api.kobara.app/v1/payments",',
    '    data=body, method="POST", headers={"Authorization": "Bearer " + key,',
    '    "Content-Type": "application/json", "Idempotency-Key": "order-1042-attempt-1"})',
    'with urllib.request.urlopen(request, timeout=30) as response:',
    '    result = json.load(response)',
    '# Stocker result["data"]["id"] avant la redirection.',
  ].join("\n"),
};

export function languageMetadata(lang: Language): Metadata {
  const url = "https://docs.kobara.app/docs/" + lang;
  return { title: { absolute: names[lang] + " : API de paiement Kobara" },
    description: "Créez un paiement Kobara en " + names[lang] + " et configurez la confirmation serveur.",
    alternates: { canonical: url, languages: languageAlternates(url) },
    openGraph: { title: names[lang] + " : API de paiement Kobara", url, type: "website" } };
}

export function LanguageGuide({ lang }: { lang: Language }) {
  return <main className="min-h-screen bg-[#07111F] text-[#e5edf7]">
    <article className="mx-auto max-w-4xl space-y-8 px-5 py-16 sm:px-8">
      <Link href="/docs" className="text-orange-400">Documentation Kobara</Link>
      <h1 className="text-4xl font-semibold">Intégrer les paiements avec {names[lang]}</h1>
      <p className="leading-8 text-slate-300">Cet exemple REST s’exécute sur votre serveur. Configurez KOBARA_API_KEY dans son environnement et utilisez une clé autorisée à créer des paiements. Le montant et la référence sont des exemples à remplacer par les données de votre commande.</p>
      <CodeBlock language={names[lang]} code={snippets[lang]} />
      <h2 className="text-2xl font-semibold">Redirection et confirmation</h2>
      <p className="leading-8 text-slate-300">Enregistrez data.id avec votre commande avant d’ouvrir data.payment_url dans le navigateur. Si l’appel est interrompu, conservez la même clé d’idempotence et le même corps pour reprendre la tentative. Ne confirmez pas la commande sur le seul retour du navigateur.</p>
      <p className="leading-8 text-slate-300">Configurez un endpoint HTTPS et vérifiez Kobara-Signature sur le corps brut avec le secret de cet endpoint. Contrôlez l’environnement, le montant et l’identifiant avant de traiter payment.succeeded une seule fois.</p>
      <div className="flex flex-wrap gap-5 text-orange-400"><Link href={"/docs/" + lang + "-sdk"}>Guide SDK</Link><Link href="/docs/webhooks">Webhooks</Link><Link href="/docs/quickstart">Démarrage rapide</Link></div>
    </article>
  </main>;
}

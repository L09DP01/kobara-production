# Kobara – migration IA vers OpenAI

## Configuration

Le serveur utilise directement l'API OpenAI Chat Completions. Aucun secret ne doit entrer dans Git, dans une variable `NEXT_PUBLIC_*`, ni dans les chats. Créer une clé de projet dédiée (de préférence une clé de compte de service) dans le tableau de bord OpenAI et configurer la facturation/budget du projet.

Seule la clé `OPENAI_API_KEY` est obligatoire pour les services IA. En local, mettre la clé dans `.env.local` (et dans `.dev.vars` pour un aperçu Worker, fichiers ignorés par Git). Sur Cloudflare, ajouter `OPENAI_API_KEY` en **Secret** à l'environnement de test puis, après validation, au Worker de production. Ne réutiliser aucun secret de production en test. La clé OpenAI n'est pas celle d'un abonnement ChatGPT.

| Variable facultative | Valeur par défaut | Fonction |
|---|---|---|
| `OPENAI_MODEL` | vide | Modèle global de secours, si aucune surcharge valable par service |
| `DOCS_AI_MODEL` | `gpt-6.1-terra` | Assistant intégration (documentation et OpenAPI) |
| `SUPPORT_AI_MODEL` | `gpt-6-luna` | Support web |
| `WHATSAPP_AI_MODEL` | `gpt-6-luna` | WhatsApp |
| `TELEGRAM_AI_MODEL` | `gpt-6-luna` | Telegram |
| `CGU_ANALYSIS_MODEL` | `gpt-6.1-terra` | Règles CGU proposées pour revue admin |
| `COMPLIANCE_AI_MODEL` | `gpt-6.1-terra` | Rapport explicatif post-décision KYC |
| `PROMOTION_AI_MODEL` | `gpt-6-luna` | Brouillons promotions |
| `LOG_DIAGNOSTIC_AI_MODEL` | `gpt-6-luna` | Diagnostic et surveillance des logs agrégés |
| `NATCASH_SMS_AI_MODEL` | `gpt-6-luna` | Extraction de secours SMS, vérifiée sur le message original |
| `KYC_DOCUMENT_AI_MODEL` | `gpt-6-luna` | Lisibilité du document (conseil humain seulement) |
| `OPENAI_KYC_DOCUMENT_REVIEW_ENABLED` | `false` | Activer uniquement après validation des règles de confidentialité et traitement des documents |

Les valeurs historiques de modèles d'autres fournisseurs sont ignorées. Les clés des autres services (Didit, Supabase, Kapso, Stripe, Pay'm, etc.) ne changent pas. On conserve le champ historique `gemini_review` de la base pour ne pas casser les dossiers ou les sessions Didit; il ne désigne plus un fournisseur actif.

La vérification d'identité, de correspondance faciale et de preuve de vie reste chez Didit ou les examinateurs humains. Les anciens parcours d'upload manuel ne donnent jamais d'approbation en se fondant sur une sortie IA. Même s'il est activé, le module OpenAI de lisibilité n'envoie jamais le selfie et ne décide pas du statut KYC.

## Validation avant fusion / déploiement

- `npm ci` puis `npm run test:openai` et les tests de support, promotion, KYC et paiement. Les tests OpenAI utilisent un transport HTTP factice, aucune requête facturée, aucun vrai document client ou paiement.
- Dans un environnement séparé, configurer une clé de test et activer les modèles autorisés par le projet. Tester l'assistant docs avec une question MonCash en français et créole, vérifier les liens/références et le comportement en cas de 401/429. Vérifier support web/WhatsApp/Telegram avec des données fictives, rapport conformité et CGU avec exemples fictifs, promotions en brouillon seulement, et SMS dans le sandbox sans crédit réel.
- Examiner les flux de données client, consentements et conditions de traitement du nouveau prestataire avant toute activation en production. `store: false` désactive le stockage de la réponse par la requête, mais ne constitue pas à lui seul une politique de rétention nulle. Laisser la revue document désactivée si non approuvée.
- Ne modifier aucune clé de paiement ni configuration Didit. Ne pas supprimer les anciens secrets Google avant la validation et la fin du besoin de rollback; après bascule validée, ils ne sont plus utilisés.
- Le diagnostic système contrôle la disponibilité de la clé/modèle OpenAI via l'API de métadonnées, il ne confirme pas à lui seul le fonctionnement de la génération.

Références API : https://developers.openai.com/api/docs/models et https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create

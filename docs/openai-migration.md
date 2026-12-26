# Configuration OpenAI

Dans Cloudflare, ajouter `OPENAI_API_KEY` comme secret, puis les variables de modèle présentes dans `.env.example`. La variable spécifique a priorité sur `OPENAI_MODEL`, puis sur le défaut du service.

Les modèles gpt-6.1-terra et gpt-6-luna figurent dans https://developers.openai.com/api/docs/models. Leur accès effectif dépend du projet OpenAI. Le client utilise Responses API avec store:false et des délais bornés, sans journalisation de clé ni de réponse fournisseur.

Les services Docs, support, WhatsApp, Telegram, CGU, conformité, promotions, diagnostic de logs et secours de parsing SMS utilisent OpenAI. Le chemin déterministe SMS et les règles de paiement restent inchangés.

La revue documentaire KYC est désactivée par défaut. Lorsqu'elle est explicitement activée, elle fournit uniquement un avis de qualité à l'examinateur humain, jamais une comparaison faciale, une preuve de vie ou une décision KYC. Le champ historique `gemini_review` reste compatible avec les dossiers et identifiants Didit. Aucune migration n'est nécessaire.

Après configuration, vérifier dans System Core la disponibilité du modèle Docs, puis effectuer une requête non sensible dans chaque service. Le contrôle du modèle ne prouve pas la génération effective. Les tests locaux interceptent les appels HTTP sans envoyer de données à OpenAI.

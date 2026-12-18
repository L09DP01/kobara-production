import { fact, kobaraFacts } from "./kobara-facts";

export type GuideSection = { title: string; paragraphs: string[] };
export type Guide = {
  slug: string; title: string; h1: string; description: string; intro: string;
  provider: "natcash" | "moncash" | "card";
  sections: GuideSection[]; faq: { question: string; answer: string }[];
};

const commonFaq = [
  { question: "Comment confirmer une commande ?", answer: "Vérifiez la signature du webhook sur le corps brut, puis rapprochez l’identifiant du paiement de votre commande. Un retour navigateur seul ne prouve pas le paiement." },
  { question: "Peut-on proposer MonCash et NatCash ensemble ?", answer: "Oui, si les deux moyens sont activés pour votre compte. Le fournisseur kobara ouvre le checkout unifié ; vous pouvez aussi demander un moyen précis." },
];

export const guides: Record<string, Guide> = {
  "api-natcash": {
    slug: "api-natcash", title: "API NatCash Haïti | Paiements en ligne | Kobara",
    h1: "API NatCash pour Haïti",
    description: "Intégrez NatCash à votre site avec l’API Kobara : création en HTG, checkout, confirmation signée et gestion des reprises.",
    intro: "Pour proposer un paiement NatCash sur votre boutique, votre serveur crée une demande chez Kobara puis transmet le lien de paiement au client. Kobara sert de passerelle : cette intégration ne donne pas accès à l’API officielle de Natcom. Elle permet de conserver la même architecture lorsque vous ajoutez MonCash ou les cartes.",
    provider: "natcash",
    sections: [
      { title: "Ce qui est particulier avec NatCash", paragraphs: [
        "Le parcours dépend de la configuration du marchand. Avec la passerelle SMS, le checkout affiche le numéro destinataire, le montant et un contenu de référence. Le client doit utiliser cette référence lors du transfert. Dans un parcours fournisseur, la destination peut être différente : utilisez toujours le lien retourné, sans reconstruire une URL à partir d’un numéro.",
        "Un paiement peut rester en attente pendant que le client effectue le transfert ou que la confirmation est rapprochée. Ne déclarez pas immédiatement une commande en échec parce que le navigateur a été fermé. Affichez un état d’attente dans votre boutique et laissez votre serveur recevoir l’événement de confirmation. Une nouvelle demande pourrait créer une deuxième référence.",
        "Avant de mettre le bouton en ligne, activez NatCash dans votre compte marchand et vérifiez le routage choisi. Configurez également le webhook correspondant à votre environnement. L’API ne remplace pas cette configuration : une demande correctement créée ne garantit pas que tous les moyens soient disponibles pour votre compte."
      ] },
      { title: "Tarifs et limites Kobara", paragraphs: [
        "Frais des paiements locaux : " + fact(kobaraFacts.localFee) + ". Montant minimum NatCash : " + fact(kobaraFacts.natcashMinimum) + ". Frais d’installation : " + fact(kobaraFacts.installationFee) + ". Abonnement : " + fact(kobaraFacts.subscription) + ".",
        "Ces éléments doivent être vérifiés pour votre compte avant de publier un prix dans votre application. Distinguez le montant demandé, les frais appliqués et le net marchand. Ne calculez pas un revenu définitif à partir du seul montant saisi par le client : utilisez les données de confirmation et les relevés du dashboard pour rapprocher les opérations."
      ] },
      { title: "Le même flux que MonCash", paragraphs: [
        "Créez d’abord une commande dans votre base avec un identifiant stable et un montant calculé côté serveur. Envoyez ensuite une requête de création avec provider égal à natcash. Conservez l’identifiant retourné avec la tentative avant de remettre le lien au navigateur. Le client peut alors suivre les instructions du checkout sans que votre application collecte ses identifiants de portefeuille.",
        "Si la connexion tombe avant la réponse, réutilisez la même clé d’idempotence et le même corps. Un conflit peut indiquer que la demande précédente est encore en cours ou que son contenu diffère. Attendez de connaître son résultat avant de créer une nouvelle tentative. La page de retour doit présenter le résultat connu de votre serveur plutôt que supposer que le paiement a réussi.",
        "Pour le suivi, prévoyez une transition de commande en attente vers payée uniquement après validation de l’événement. Fréquence de vérification : " + fact(kobaraFacts.statusCheckInterval) + ". Expiration : " + fact(kobaraFacts.paymentExpiry) + ". Ces paramètres ne doivent pas être déduits du temps passé sur la page."
      ] },
      { title: "Pourquoi utiliser Kobara", paragraphs: [
        "Une seule intégration peut servir aux moyens locaux et aux cartes disponibles sur le compte. Votre application conserve la création des commandes et la logique de livraison ; le dashboard Kobara fournit un espace pour consulter les transactions et leurs références. Si vous gérez plusieurs activités, associez chaque intégration au bon compte marchand plutôt que partager une clé entre toutes les boutiques.",
        "Les webhooks signés permettent de traiter une confirmation indépendamment de la session du client. Vérifiez le secret propre à l’endpoint, l’environnement et le montant attendu. Enregistrez une clé de déduplication avant de déclencher une livraison. Pour les détails de la signature et les exemples complets, consultez le contrat de la documentation."
      ] },
      { title: "Préparer la réception des événements", paragraphs: [
        "Dans votre endpoint, lisez le corps de la requête avant tout middleware qui transforme le JSON. Récupérez le timestamp et la signature du header Kobara-Signature. Calculez le HMAC-SHA256 du timestamp suivi d’un point et du corps brut avec le secret de l’endpoint. Comparez les signatures en temps constant et rejetez les messages trop anciens. La page Webhooks montre un exemple Node.js complet.",
        "Conservez une association entre l’identifiant Kobara et votre commande. À réception de payment.succeeded, vérifiez l’environnement et les données financières avant de mettre à jour la commande. Enregistrez la confirmation et la déduplication dans une transaction. Pour diagnostiquer une attente, consultez la référence dans le dashboard et les livraisons webhook, sans demander au client son code secret NatCash."
      ] },
    ],
    faq: [
      { question: "Existe-t-il une API NatCash pour les développeurs ?", answer: "Kobara propose sa propre API pour intégrer NatCash via sa passerelle. Ce n’est pas une documentation de l’API officielle de Natcom." },
      { question: "Quel est le montant minimum ?", answer: "Minimum NatCash : " + fact(kobaraFacts.natcashMinimum) + ". Vérifiez les conditions applicables à votre compte." },
      { question: "Que se passe-t-il si le client ferme la page après avoir payé ?", answer: "Votre serveur doit attendre la confirmation signée et traiter la commande indépendamment du retour navigateur." },
      { question: "Quels sont les frais ?", answer: "Frais locaux : " + fact(kobaraFacts.localFee) + "." },
      ...commonFaq,
    ],
  },
  "api-moncash": {
    slug: "api-moncash", title: "API MonCash Haïti | Paiements en ligne | Kobara",
    h1: "API MonCash pour Haïti",
    description: "Découvrez l’intégration MonCash via Kobara : clé serveur, paiement en gourdes, redirection, sandbox et webhook signé.",
    intro: "L’API MonCash de Kobara relie votre application au parcours de paiement mobile proposé par la passerelle. Vous créez une demande depuis votre serveur et ouvrez le lien retourné pour que le client puisse payer. L’API Kobara n’est pas l’API officielle de Digicel et ne remplace pas les conditions du fournisseur.",
    provider: "moncash",
    sections: [
      { title: "Ce qui est particulier avec MonCash", paragraphs: [
        "Le client autorise le paiement dans le parcours disponible pour votre configuration. Selon le mode activé, il peut être redirigé vers le fournisseur ou suivre les instructions présentées par Kobara. Ne supposez pas que le même écran sera utilisé pour chaque marchand : la destination renvoyée par l’API fait foi pour la navigation.",
        "Un retour vers votre boutique peut intervenir avant la réception du webhook. Gardez donc la commande en attente tant que votre serveur n’a pas reçu une confirmation authentifiée. Une page de retour peut afficher la référence et inviter le client à consulter son historique sans lui demander de payer une seconde fois."
      ] },
      { title: "Tarifs Kobara", paragraphs: [
        "Frais des paiements locaux : " + fact(kobaraFacts.localFee) + ". Minimum MonCash : " + fact(kobaraFacts.moncashMinimum) + ". Installation : " + fact(kobaraFacts.installationFee) + ". Abonnement : " + fact(kobaraFacts.subscription) + ".",
        "Vérifiez les conditions du compte avant de présenter un montant net à votre équipe. Les frais, la devise et les éventuelles conditions commerciales doivent être rapprochés des informations de transaction. Évitez d’inscrire un tarif fixe dans votre code de checkout : un changement de configuration ne devrait pas nécessiter de modifier votre logique de commande."
      ] },
      { title: "Créer puis confirmer le paiement", paragraphs: [
        "Vérifiez que votre compte marchand est habilité à recevoir MonCash et créez une clé disposant de la permission de création. Le navigateur ne doit jamais recevoir cette clé. Votre backend récupère le montant de la commande dans sa propre base, construit le corps JSON et conserve la clé d’idempotence avec la tentative.",
        "Après une réponse réussie, stockez data.id et data.reference puis dirigez le client vers data.payment_url. Si une réponse est perdue, répétez la même opération avec la même clé et le même corps. Si la requête est encore en cours ou en conflit, ne créez pas automatiquement une nouvelle demande. Examinez d’abord l’état de la tentative.",
        "Configurez un endpoint webhook HTTPS dans le même environnement que votre clé. Vérifiez le HMAC sur les octets du corps reçu avant de lire le JSON. Contrôlez le timestamp et l’environnement, puis vérifiez l’identifiant, le montant et la devise attendus. Les livraisons peuvent être répétées : la mise à jour de votre commande doit être idempotente."
      ] },
      { title: "Intégration directe ou passerelle Kobara", paragraphs: [
        "Une intégration directe implique de suivre le contrat et les modalités d’accès du fournisseur. Avec Kobara, votre application utilise le contrat de la passerelle et son dashboard. Le délai dépend dans les deux cas de la vérification du compte, de votre architecture et des tests ; aucun délai d’activation ne peut être garanti ici.",
        "Pour la réconciliation, comparez les références de votre boutique avec les identifiants Kobara et les événements reçus. Le support peut examiner une référence sans que vous lui communiquiez votre clé secrète. MonCash, NatCash et les cartes peuvent partager le même flux applicatif, sous réserve de leur activation sur le compte."
      ] },
      { title: "Sandbox et passage en production", paragraphs: [
        "Utilisez les identifiants de test et les moyens disponibles dans votre environnement de test pour vérifier votre logique de commande. Configurez un secret webhook distinct pour chaque environnement. Testez aussi la perte de connexion, les notifications répétées et le retour du client avant confirmation. Ne mélangez pas une commande de test et un paiement réel.",
        "Avant le lancement, vérifiez les permissions de la clé Live, les URL de retour autorisées et la réception des événements sur votre serveur public. Passez ensuite aux identifiants de production dans votre gestionnaire de secrets. Une intégration validée en test ne prouve pas que le compte Live est activé."
      ] },
      { title: "Vérifier les reprises et les retours", paragraphs: [
        "Une réponse HTTP réussie à la création ne signifie pas que le paiement est confirmé. Stockez la réponse de création avec votre tentative et affichez une page d’attente si nécessaire. Ne faites pas dépendre l’expédition du chargement de la page de succès. Un client peut autoriser son paiement puis quitter le navigateur avant que votre boutique ne reçoive la confirmation.",
        "Préparez un test où le webhook arrive avant le retour du client, puis un autre où il arrive après. Dans les deux cas, la page de commande doit lire le même état enregistré en base. Vérifiez aussi qu’une livraison répétée ne déclenche pas deux reçus. Pour chaque erreur, conservez la référence de commande et le code de réponse, mais excluez les clés et les données sensibles des journaux."
      ] },
    ],
    faq: [
      { question: "Comment obtenir une API MonCash ?", answer: "Pour le parcours Kobara, créez un compte marchand habilité et une clé API dans le dashboard. Pour une intégration directe, adressez-vous à Digicel." },
      { question: "Kobara remplace-t-il le compte MonCash Business ?", answer: "Kobara est une passerelle distincte. Les conditions de compte et de routage dépendent de votre configuration et du fournisseur." },
      { question: "Comment tester en sandbox ?", answer: "Utilisez une clé et un endpoint webhook de test, puis vérifiez la création, le retour et la confirmation sans mélanger les environnements." },
      ...commonFaq.slice(0, 1),
      { question: "Quels frais appliquer ?", answer: "Frais locaux : " + fact(kobaraFacts.localFee) + ". Consultez les conditions de votre compte." },
    ],
  },
  "paiement-par-carte-haiti": {
    slug: "paiement-par-carte-haiti", title: "Paiement par carte en Haïti | Kobara",
    h1: "Accepter les paiements par carte en Haïti",
    description: "Découvrez comment accepter les cartes en Haïti avec Kobara, préparer votre compte et confirmer les paiements par webhook.",
    intro: "Une boutique haïtienne qui souhaite accepter des cartes doit choisir un parcours compatible avec son pays, son activité et ses comptes de règlement. Kobara propose un checkout hébergé lorsque le compte et le moyen sont activés. Cette option ne constitue pas une ouverture automatique de compte Stripe.",
    provider: "card",
    sections: [
      { title: "Pourquoi vérifier la disponibilité de Stripe ?", paragraphs: [
        "La liste officielle des pays et régions pris en charge par Stripe ne présente pas Haïti comme marché d’ouverture directe. La disponibilité dépend du pays de l’entreprise et des exigences de vérification ; le fait qu’un client puisse utiliser une carte internationale ne signifie pas qu’un marchand peut ouvrir un compte local. Consultez la liste Stripe avant de choisir un modèle.",
        "Kobara fournit une interface de paiement distincte. Les cartes dépendent de l’approbation du compte USD, de la configuration du traitement et des moyens activés. Pour un marchand éligible à une connexion Stripe, le parcours peut demander un onboarding officiel. Pour un traitement géré par la plateforme, les autorisations nécessaires doivent être obtenues."
      ] },
      { title: "La solution Kobara", paragraphs: [
        "Votre serveur crée une demande avec provider égal à card et reçoit une URL de checkout. Le client saisit ses informations de carte dans les champs sécurisés du checkout plutôt que dans les formulaires de votre boutique. Ne demandez jamais le numéro complet, la date d’expiration ou le cryptogramme dans votre API.",
        "Les frais carte sont indiqués ici : " + fact(kobaraFacts.cardFee) + ". Vérifiez le devis et la devise de règlement avant la confirmation. Une commande affichée en gourdes peut être convertie en dollars selon la configuration applicable. Conservez le devis et rapprochez les montants dans leur devise respective."
      ] },
      { title: "Comment ça marche", paragraphs: [
        "Commencez par activer la méthode dans votre compte et terminer les vérifications demandées. Ensuite, créez la commande sur votre serveur et envoyez son montant à Kobara avec une clé d’idempotence. Enregistrez l’identifiant retourné avant de rediriger le navigateur vers le checkout.",
        "Le client confirme dans le formulaire sécurisé et peut être invité à effectuer une authentification bancaire. Après son retour, affichez l’état connu de la commande. Le serveur doit attendre le webhook signé pour autoriser la livraison. Une interruption de l’authentification ne doit pas déclencher une nouvelle transaction automatiquement."
      ] },
      { title: "Sécurité et conformité", paragraphs: [
        "Séparez les secrets de votre application des données visibles dans le navigateur. Le checkout hébergé réduit les données sensibles que votre propre serveur doit manipuler, sans supprimer vos obligations de sécurité. Protégez les comptes administrateurs, limitez les accès et ne consignez pas les données de carte dans les journaux.",
        "Vérifiez la signature des événements avec le secret de votre endpoint. Comparez l’environnement, l’identifiant et les montants attendus avant d’enregistrer la confirmation. Les remboursements et litiges demandent un suivi opérationnel : consultez les états du dashboard et documentez les actions de votre équipe."
      ] },
      { title: "Comparer les parcours", paragraphs: [
        "Un paiement par carte et un transfert mobile ne demandent pas les mêmes actions au client. Dans votre interface de commande, présentez les moyens disponibles sans promettre que chacun fonctionne dans toutes les devises. Le checkout indique les conditions du parcours retenu avant que le client confirme.",
        "Un compte Stripe direct implique une relation avec Stripe et une éligibilité dans un pays pris en charge. Un checkout Kobara permet de regrouper les moyens activés dans une intégration de passerelle. Ces parcours ne sont pas interchangeables : vérifiez les responsabilités de règlement, de support et de conformité avant de décider."
      ] },
      { title: "Kobara et les autres solutions", paragraphs: [
        "Le choix dépend de votre implantation et de vos besoins. Une intégration directe avec un prestataire peut convenir si votre entreprise est éligible et souhaite gérer son contrat, ses outils et ses notifications. Une passerelle peut réunir plusieurs moyens dans un checkout commun. Elle ajoute toutefois ses propres conditions et sa propre configuration. Comparez les responsabilités de support et de règlement avant de choisir.",
        "Si votre boutique propose aussi MonCash et NatCash, le fournisseur kobara permet de présenter les moyens activés dans un checkout unifié. Si vous demandez card, vous présélectionnez la carte. Dans les deux cas, la création appartient au backend. Conservez l’identifiant retourné pour rapprocher les confirmations et ne transmettez jamais une clé secrète au navigateur.",
        "Testez les erreurs de saisie et l’authentification bancaire dans l’environnement approprié. Une carte peut être refusée même lorsque le formulaire est valide. Affichez un message qui invite à vérifier le statut avant de recommencer. En cas de coupure, réutilisez la même clé d’idempotence et le même corps pour la tentative existante."
      ] },
    ],
    faq: [
      { question: "Kobara est-il Stripe ?", answer: "Non. Kobara est une passerelle distincte ; le traitement par carte peut utiliser Stripe selon la configuration et l’éligibilité du compte." },
      { question: "Puis-je accepter une carte sans collecter ses données ?", answer: "Oui, le client saisit ses données dans le checkout sécurisé hébergé. Votre serveur reçoit un identifiant et une URL." },
      { question: "Quels sont les frais carte ?", answer: "Frais carte : " + fact(kobaraFacts.cardFee) + "." },
      { question: "Toutes les cartes sont-elles acceptées ?", answer: "L’acceptation dépend du réseau, du compte, de l’émetteur et de l’authentification. Une autorisation peut être refusée." },
      commonFaq[0],
    ],
  },
};

export const guideLinks = Object.values(guides).map(({ slug, h1 }) => ({ href: "/" + slug, label: h1 }));

import type { GuideSection } from "./seo-content";

export type Article = {
  slug: string; title: string; description: string; intro: string;
  published: string; updated: string; sections: GuideSection[];
};

export const articles: Record<string, Article> = {
  "comment-integrer-moncash-api": {
    slug: "comment-integrer-moncash-api",
    title: "Comment intégrer l’API MonCash à votre boutique",
    description: "Un tutoriel pratique pour créer une commande MonCash avec Kobara, gérer les retours et vérifier les webhooks.",
    intro: "Ajouter MonCash à une boutique commence par une question simple : qui sait qu’une commande a réellement été payée ? Le navigateur ne suffit pas. Ce tutoriel décrit un parcours avec la passerelle Kobara, depuis la préparation de la commande jusqu’à la confirmation de votre serveur.",
    published: "2026-12-18", updated: "2026-12-18",
    sections: [
      { title: "1. Définir la commande avant le paiement", paragraphs: [
        "Dans votre application, créez une commande avec un identifiant interne et les articles sélectionnés. Recalculez le total à partir de votre catalogue côté serveur. Le montant envoyé au service de paiement ne doit pas provenir directement d’un formulaire modifiable dans le navigateur. Conservez aussi la devise et la version du panier. Si le client change son panier après la création du paiement, il faut décider si la commande précédente doit être abandonnée avant de créer une nouvelle tentative.",
        "Séparez l’état commercial de la commande de l’état technique du paiement. Une commande peut être préparée, en attente de paiement, payée ou annulée. Une tentative possède son propre identifiant et peut rester incertaine après une coupure. Cette séparation évite qu’un simple rechargement de page provoque une nouvelle demande de paiement. Elle permet également au support de retrouver ce qui s’est passé sans modifier les articles achetés."
      ] },
      { title: "2. Préparer le compte marchand", paragraphs: [
        "Dans Kobara, vérifiez que votre compte peut créer des paiements et que MonCash est activé dans l’environnement choisi. Créez une clé API autorisée à créer des paiements. Conservez-la dans le gestionnaire de secrets de votre serveur. Ne l’insérez pas dans une application mobile distribuée ou dans le code JavaScript du navigateur. Une clé divulguée doit être révoquée et remplacée, même si elle était destinée aux tests.",
        "Préparez une URL de retour qui affiche la commande de votre application. Configurez également un endpoint webhook accessible en HTTPS. Le secret de cet endpoint est différent de la clé API. Les configurations de test et de production restent distinctes : vérifiez que les deux secrets utilisés correspondent au même environnement que la demande."
      ] },
      { title: "3. Envoyer la demande", paragraphs: [
        "Votre serveur appelle POST /v1/payments avec le montant, la devise HTG et le fournisseur moncash. Ajoutez une référence interne dans les métadonnées pour faciliter les recherches. Envoyez une clé d’idempotence propre à cette tentative. Si votre application reçoit deux clics rapides, elle doit retrouver la même tentative plutôt que produire deux clés différentes.",
        "Une réponse de création indique que la demande existe, pas nécessairement que le client a payé. Enregistrez data.id et la référence Kobara avec la commande. Utilisez l’URL de paiement retournée par l’API ; ne construisez pas une adresse à partir d’un identifiant supposé. Selon la configuration, le client peut arriver sur un parcours fournisseur ou une page hébergée par Kobara."
      ] },
      { title: "4. Traiter le retour du client", paragraphs: [
        "La page de retour doit retrouver la commande à partir d’une référence liée à la session de votre utilisateur. Ne révélez pas les détails d’une commande à une personne qui n’y a pas accès. Si le statut est encore en attente, affichez une indication claire et évitez de proposer immédiatement un nouveau paiement. Le client peut fermer son navigateur sans empêcher la réception de la confirmation côté serveur.",
        "Une URL de succès n’est pas une preuve cryptographique. Une personne peut la saisir directement, revenir en arrière ou la partager. Votre application ne doit donc pas débloquer un téléchargement, expédier un produit ou activer un abonnement uniquement parce que cette page a été ouverte. Le traitement doit dépendre de l’état enregistré par votre serveur après vérification."
      ] },
      { title: "5. Vérifier le webhook", paragraphs: [
        "Recevez le corps HTTP brut avant toute transformation JSON. Lisez le timestamp et la signature dans Kobara-Signature, puis calculez le HMAC avec le secret de l’endpoint. Comparez les signatures en temps constant et rejetez les messages trop anciens. La documentation précise le format exact. N’utilisez pas une nouvelle sérialisation du JSON pour vérifier le message : les octets peuvent être différents.",
        "Après validation, vérifiez l’environnement, le type d’événement, l’identifiant du paiement et les données financières attendues. Le montant de règlement peut différer du devis initial si une conversion intervient. Enregistrez la confirmation de manière transactionnelle afin qu’une livraison répétée ne déclenche pas deux expéditions. Retournez une réponse de succès après avoir durablement pris en charge l’événement."
      ] },
      { title: "6. Reprendre après une interruption", paragraphs: [
        "Une erreur réseau après l’envoi ne dit pas si Kobara a reçu la requête. Réessayez avec la même clé d’idempotence et exactement le même corps. Si la réponse indique un conflit ou un traitement en cours, conservez la tentative et examinez son état dans le dashboard. Changer la clé à chaque erreur risque de créer une nouvelle demande alors que la précédente reste valable.",
        "Testez également le cas où votre serveur reçoit le webhook avant le retour du client. Les deux chemins doivent lire le même état de commande. Si une livraison échoue, utilisez les outils de relance du dashboard et vérifiez les journaux sans y inscrire vos secrets. Une relance doit pouvoir être traitée sans effet supplémentaire."
      ] },
      { title: "7. Préparer le lancement", paragraphs: [
        "En test, exercez la création, le retour, une notification répétée et une commande qui reste en attente. Vérifiez que les erreurs sont présentées sans révéler les détails internes du serveur. Préparez une procédure de support qui demande la référence de commande et l’identifiant du paiement, jamais la clé API ou les identifiants du portefeuille du client.",
        "Avant d’utiliser le mode Live, confirmez l’activation du compte et des moyens souhaités. Configurez les URL de retour autorisées et le webhook Live. Remplacez les secrets dans votre environnement de déploiement, puis vérifiez que les journaux distinguent bien les opérations de test des opérations réelles. Consultez les conditions commerciales de votre compte pour les frais applicables."
      ] },
    ],
  },
  "comment-integrer-natcash-api": {
    slug: "comment-integrer-natcash-api",
    title: "Comment intégrer l’API NatCash avec Kobara",
    description: "Tutoriel NatCash : commande en gourdes, checkout, reprise réseau et confirmation serveur avec Kobara.",
    intro: "Un parcours NatCash doit rester compréhensible même si le client quitte la boutique pour effectuer son transfert. Avec Kobara, votre application crée une demande et conserve sa référence ; la confirmation arrive ensuite sur votre serveur. Voici comment organiser ces étapes sans confondre navigation et encaissement.",
    published: "2026-12-18", updated: "2026-12-18",
    sections: [
      { title: "1. Choisir le parcours", paragraphs: [
        "Kobara expose une API de passerelle pour NatCash. Ce contrat ne correspond pas à l’API officielle de Natcom. Vérifiez dans votre compte marchand que le moyen est activé et que le routage choisi correspond à votre activité. Une configuration utilisant la passerelle SMS peut présenter le numéro destinataire et le contenu à inscrire dans le transfert. Un autre routage peut diriger le client vers une page du fournisseur.",
        "Votre application n’a pas à reproduire ces écrans. Utilisez le lien retourné par Kobara et affichez une explication simple avant la redirection. Le client doit comprendre qu’il devra terminer le paiement dans le parcours proposé. Ne lui demandez jamais son code secret de portefeuille ni un code à usage unique dans votre propre formulaire."
      ] },
      { title: "2. Préparer les données serveur", paragraphs: [
        "Créez une commande en attente dans votre base et calculez son montant depuis les prix de votre catalogue. Pour NatCash, un montant entier en gourdes permet d’éviter les ambiguïtés d’arrondi dans le parcours local. Enregistrez la devise et la référence de commande avec le montant. Si votre site affiche d’autres devises, clarifiez le montant qui sera réellement demandé avant de rediriger.",
        "Une clé API Kobara doit rester dans les secrets du backend. Donnez-lui les permissions nécessaires et configurez un endpoint webhook dans le même environnement. Les données personnelles du payeur ne doivent pas être ajoutées sans besoin. Vérifiez les champs optionnels du contrat avant de rendre un nom ou un téléphone obligatoire dans votre interface."
      ] },
      { title: "3. Créer une tentative stable", paragraphs: [
        "Envoyez une requête de création avec provider natcash, currency HTG et le montant calculé. Ajoutez une clé d’idempotence liée à la tentative. Conservez cette clé avec la commande avant l’appel, afin qu’un second clic ou un redémarrage du serveur puisse reprendre la même opération. Une nouvelle clé représente une nouvelle demande, pas une simple reprise.",
        "Après une réponse valide, enregistrez data.id et la référence retournée. Redirigez ensuite le client vers data.payment_url. Ne composez pas vous-même une URL de fournisseur à partir de la référence. Le routage peut changer selon la configuration et le lien retourné représente la destination prévue pour cette demande."
      ] },
      { title: "4. Expliquer l’attente", paragraphs: [
        "Un paiement en attente n’est pas un paiement échoué. Le client peut avoir besoin de passer dans son application de portefeuille ou de suivre des instructions affichées par Kobara. Votre boutique peut afficher la référence de commande et un état d’attente. Évitez de demander au client de recommencer tant que la première demande n’a pas un résultat connu.",
        "Si le client ferme la page, votre serveur doit continuer à recevoir les événements. Une actualisation de navigateur ne doit pas réinitialiser la commande. Pour une passerelle SMS, la référence de contenu sert au rapprochement du transfert : le client doit suivre les instructions exactes de la page de paiement. N’inventez pas un code de référence dans votre application."
      ] },
      { title: "5. Authentifier les notifications", paragraphs: [
        "Configurez votre route webhook pour recevoir les octets du corps avant le parsing JSON. Utilisez le secret de l’endpoint et le timestamp fourni par Kobara pour recalculer le HMAC selon la documentation. Vérifiez la fenêtre temporelle et comparez les signatures en temps constant. Une signature absente ou invalide doit être rejetée sans modifier la commande.",
        "Une fois la signature validée, contrôlez l’environnement, le type payment.succeeded et l’identifiant de paiement enregistré. Comparez montant et devise avec les données attendues. Traitez la mise à jour dans une transaction qui empêche les doublons. Si le même événement arrive deux fois, la deuxième livraison ne doit pas attribuer deux fois un produit ou un crédit."
      ] },
      { title: "6. Gérer les erreurs réseau", paragraphs: [
        "Si l’appel de création expire, il est possible que la demande existe déjà. Réutilisez la même clé et le même corps lors de la reprise. Une réponse de conflit peut indiquer que l’opération est toujours en cours ou que la clé a été réutilisée avec un contenu différent. Ne masquez pas ce conflit en générant automatiquement une nouvelle clé.",
        "Pour diagnostiquer une commande bloquée, rapprochez la référence interne et l’identifiant Kobara dans le dashboard. Vérifiez les livraisons webhook et leur environnement. Le support peut avoir besoin de ces références, mais pas des codes secrets du client. Gardez une trace des transitions de statut et des erreurs techniques sans enregistrer les données sensibles."
      ] },
      { title: "7. Passer des essais au lancement", paragraphs: [
        "Testez les chemins de création et de retour avec les moyens disponibles dans votre environnement de test. Simulez une interruption de votre propre connexion après l’envoi de la demande et vérifiez que la reprise retrouve la tentative. Testez aussi la réception répétée d’un webhook sur votre endpoint de développement sans modifier des paiements réels.",
        "Pour le lancement, vérifiez l’activation du compte et de NatCash en production. Configurez les URL de retour et le secret webhook Live dans votre serveur. Les conditions de frais et les limites doivent être confirmées pour votre compte. Une intégration validée en test ne garantit pas qu’un fournisseur soit disponible à tout instant."
      ] },
    ],
  },
  "moncash-vs-natcash-vs-stripe": {
    slug: "moncash-vs-natcash-vs-stripe",
    title: "MonCash, NatCash et Stripe : comparer les parcours",
    description: "Comparez les portefeuilles mobiles et les cartes pour une boutique en Haïti, avec leurs contraintes et le rôle de Kobara.",
    intro: "MonCash, NatCash et Stripe ne désignent pas le même type de service. Pour choisir une architecture de paiement, partez des moyens que vos clients utilisent, du pays de votre entreprise et de la façon dont vous souhaitez confirmer les commandes.",
    published: "2026-12-18", updated: "2026-12-18",
    sections: [
      { title: "Comprendre les trois rôles", paragraphs: [
        "MonCash est un service de paiement mobile associé à Digicel ; NatCash est un service de paiement mobile associé à Natcom. Leurs parcours permettent à des clients utilisant les portefeuilles correspondants d’effectuer des transferts. Stripe fournit une infrastructure de paiement, notamment pour les cartes et les portefeuilles compatibles. Son modèle de compte et ses exigences de disponibilité diffèrent de ceux des services mobiles locaux.",
        "Kobara se situe au niveau de la passerelle. Votre application peut demander un paiement via une API commune et recevoir un lien vers le parcours approprié. Cela ne transforme pas les trois produits en services identiques. Les conditions d’activation, de règlement et de support restent liées au moyen sélectionné et à votre configuration."
      ] },
      { title: "Partir des clients de la boutique", paragraphs: [
        "Une boutique qui sert des clients en Haïti peut avoir intérêt à proposer des portefeuilles mobiles en plus des cartes. Examinez les demandes du support et les abandons de commande pour comprendre quels moyens manquent réellement. Ne déduisez pas la préférence d’un client de son seul pays ou du type de téléphone qu’il utilise. Présentez les options activées et laissez le client choisir.",
        "Pour une activité qui vend aussi à l’international, les cartes peuvent compléter les moyens locaux. Vérifiez les devises affichées, les conversions et la manière dont les frais sont présentés avant le paiement. Un client doit pouvoir comprendre le montant final et l’identité du marchand. Le fait de proposer plusieurs moyens n’élimine pas les refus possibles par un émetteur."
      ] },
      { title: "Comparer les conditions d’accès", paragraphs: [
        "Un compte Stripe direct dépend du pays et des exigences de vérification de Stripe. La liste officielle des pays pris en charge ne présente pas Haïti comme marché d’ouverture directe. Cette situation peut évoluer : consultez la liste au moment de prendre une décision. Une entreprise légalement établie dans un autre pays doit vérifier ses propres critères plutôt que supposer que la nationalité du dirigeant suffit.",
        "Les comptes MonCash et NatCash suivent leurs conditions respectives. Avec une passerelle, vérifiez les exigences d’activation du compte marchand et du moyen choisi. Le fait qu’une option soit visible dans une documentation ne garantit pas qu’elle soit disponible pour votre activité. Pour les cartes, un onboarding ou une approbation supplémentaire peut être nécessaire."
      ] },
      { title: "Observer le parcours de paiement", paragraphs: [
        "Pour les portefeuilles mobiles, le client suit les instructions du fournisseur ou de la page hébergée selon le routage. Pour la carte, il saisit ses informations dans un formulaire sécurisé et peut devoir confirmer l’opération auprès de sa banque. Votre site doit gérer les retours et les interruptions dans tous les cas. Une page de succès affichée dans le navigateur ne constitue pas une preuve de réception des fonds.",
        "Conservez une référence de commande et une référence de paiement distinctes. Le lien entre elles permet de rapprocher un événement reçu plus tard avec la bonne commande. Un client peut fermer la page ou changer de réseau pendant le traitement. Votre serveur doit pouvoir terminer la mise à jour indépendamment de la présence de cette session de navigation."
      ] },
      { title: "Évaluer les frais sans raccourci", paragraphs: [
        "Comparez les conditions applicables à votre compte plutôt qu’un chiffre isolé trouvé sur une page ancienne. Les frais peuvent dépendre du moyen, de la devise et du modèle de traitement. Les conversions, les remboursements et les litiges peuvent avoir des conséquences distinctes. Demandez les conditions actuelles et vérifiez les relevés pour distinguer montant brut, frais et montant net.",
        "Dans votre système, stockez la devise avec chaque montant. Une commande affichée en gourdes peut être réglée sur un compte en dollars lorsque le parcours le prévoit. Ne comparez pas directement des nombres exprimés dans deux devises différentes. Conservez le devis initial et les données de règlement afin de pouvoir expliquer un écart à votre équipe comptable."
      ] },
      { title: "Comparer l’intégration technique", paragraphs: [
        "Une intégration directe implique d’apprendre les contrats, les erreurs et les mécanismes de notification de chaque fournisseur. Une passerelle réduit le nombre de contrats utilisés par votre application, mais ajoute sa propre configuration et ses règles d’éligibilité. Examinez les champs de création, les URL de retour et la manière dont les événements sont authentifiés avant de choisir.",
        "Avec Kobara, le serveur crée la demande et conserve l’identifiant retourné. Le checkout accueille le client, puis un webhook signé permet de confirmer la commande. Utilisez une clé d’idempotence stable pour reprendre une création dont la réponse a été perdue. Enregistrez les événements de manière à ignorer les livraisons répétées."
      ] },
      { title: "Préparer une décision opérationnelle", paragraphs: [
        "Demandez à votre équipe qui surveillera les commandes en attente, les remboursements et les demandes de support. Définissez les informations nécessaires pour retrouver une transaction sans collecter de secrets. Vérifiez que les personnes ayant accès au dashboard disposent uniquement des droits utiles à leur rôle. Documentez les étapes d’escalade quand un paiement ne peut pas être rapproché.",
        "Enfin, testez chaque moyen activé dans son environnement approprié. Une réussite sur un parcours ne valide pas automatiquement les autres. Préparez une liste de contrôle pour les clés, les domaines de retour et les webhooks de production. La meilleure combinaison dépend de votre activité et de vos clients, pas d’une promesse de compatibilité universelle."
      ] },
    ],
  },
};

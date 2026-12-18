import type { GuideSection } from "./seo-content";

export const articleDetails: Record<string, GuideSection[]> = {
  "comment-integrer-moncash-api": [
    { title: "Structurer les références", paragraphs: [
      "Gardez une table de tentatives avec la commande, l’environnement, la clé d’idempotence, le montant demandé et l’identifiant Kobara lorsqu’il est connu. Une contrainte d’unicité sur la clé empêche deux processus de créer simultanément deux tentatives pour le même clic. Si la réponse de création est perdue, retrouvez la tentative existante avant de refaire l’appel. Une commande peut avoir plusieurs tentatives successives, mais elle ne doit être livrée qu’une fois. Une nouvelle tentative doit résulter d’une décision explicite après vérification de la précédente."
    ] },
    { title: "Organiser la route de votre boutique", paragraphs: [
      "Votre route de création doit authentifier le client selon les règles de votre boutique et vérifier qu’il possède la commande. Retournez seulement l’URL de checkout et les informations nécessaires à la navigation. Ne renvoyez jamais la clé Kobara dans la réponse. Si la commande est déjà payée, présentez son reçu au lieu de générer un nouveau paiement. Si elle est annulée, demandez au client de revenir au panier plutôt que de réutiliser une URL ancienne."
    ] },
    { title: "Préparer les contrôles de support", paragraphs: [
      "Une équipe de support doit pouvoir rechercher une commande par référence interne et retrouver la tentative correspondante. Affichez le statut connu et la date du dernier événement reçu. En cas de divergence, comparez les références du dashboard avec les événements enregistrés. N’utilisez pas une capture d’écran comme preuve définitive : elle peut être incomplète ou ne pas correspondre à la commande. Consignez les vérifications effectuées et limitez l’accès aux données personnelles."
    ] },
    { title: "Tester le traitement répété", paragraphs: [
      "Préparez un test automatisé de votre handler webhook avec un corps signé dans votre environnement de développement. Vérifiez qu’une signature modifiée est rejetée, qu’un timestamp ancien est refusé et qu’un événement valable pour une autre commande ne la confirme pas. Envoyez deux fois le même événement et contrôlez qu’un seul reçu ou mouvement métier est créé. Ces tests de votre code ne remplacent pas un essai de livraison depuis le dashboard Kobara dans le bon environnement."
    ] },
    { title: "Mettre à jour sans perdre un événement", paragraphs: [
      "Si votre serveur reçoit une notification alors que votre application redémarre, il doit pouvoir reprendre le traitement. Enregistrez durablement l’événement vérifié ou effectuez la mise à jour dans une transaction avant de répondre. Une file interne peut ensuite traiter les tâches longues, comme l’envoi d’un courriel. Donnez à ces tâches leur propre clé de déduplication. Si une livraison échoue, consultez les journaux et utilisez la relance prévue dans le dashboard après avoir corrigé le problème."
    ] },
  ],
  "comment-integrer-natcash-api": [
    { title: "Comprendre le contenu de référence", paragraphs: [
      "Dans un parcours SMS Gateway, le contenu affiché sur le checkout sert à associer un transfert à une demande. Le client doit copier exactement ce contenu dans le champ prévu par son portefeuille. Votre application ne doit pas générer sa propre référence de transfert ni tenter de confirmer le paiement à partir d’un texte saisi dans un formulaire. Conservez plutôt l’identifiant de paiement retourné par l’API. Le rapprochement dépend du traitement configuré chez Kobara et ne doit pas être reproduit dans votre boutique."
    ] },
    { title: "Éviter les doubles demandes sur mobile", paragraphs: [
      "Un réseau mobile peut interrompre la réponse après que votre serveur a envoyé la demande. Désactivez temporairement le bouton pendant l’appel, mais ne comptez pas uniquement sur cette protection visuelle. Stockez une clé stable côté serveur et utilisez-la pour les requêtes répétées de la même tentative. Si le client revient sur la page, rechargez la commande existante. Un changement de montant ou de devise exige une décision explicite sur la tentative précédente avant de créer une autre demande."
    ] },
    { title: "Séparer les environnements", paragraphs: [
      "Les clés de test et de production ne doivent pas partager les mêmes données de commande sans distinction. Enregistrez l’environnement avec chaque identifiant Kobara et choisissez le secret webhook correspondant. Vérifiez ce champ après la signature, même si l’URL de réception paraît correcte. Une notification de test ne doit jamais déclencher une livraison réelle. Lorsque vous changez de configuration, vérifiez les secrets du serveur et les URL autorisées avant de recevoir des clients."
    ] },
    { title: "Préparer les vérifications de bout en bout", paragraphs: [
      "Dans votre environnement de test, vérifiez que le montant affiché sur la boutique correspond au montant envoyé à Kobara. Contrôlez que le lien retourné ouvre le parcours prévu pour le moyen choisi. Fermez ensuite le navigateur avant le retour et vérifiez que votre endpoint peut traiter une confirmation reçue indépendamment. Une page qui affiche seulement une animation d’attente ne prouve pas que le webhook est configuré ; consultez les livraisons et les journaux de votre serveur."
    ] },
    { title: "Répondre aux questions du client", paragraphs: [
      "Prévoyez un message de support qui demande la référence de commande et non le code secret du portefeuille. Si la confirmation tarde, vérifiez le statut enregistré et les événements reçus avant de suggérer un nouveau transfert. Une erreur de réseau peut concerner la navigation alors que le paiement a déjà été transmis. Documentez la procédure de rapprochement avec votre équipe pour éviter de donner des instructions contradictoires au client."
    ] },
  ],
  "moncash-vs-natcash-vs-stripe": [
    { title: "Choisir entre service direct et passerelle", paragraphs: [
      "Un contrat direct peut être pertinent lorsque votre entreprise souhaite gérer une intégration propre à un fournisseur et dispose des ressources pour la maintenir. Une passerelle peut simplifier la présentation de plusieurs moyens et la collecte des événements dans un format commun. Cette simplification ne supprime pas la nécessité de vérifier les conditions d’accès. Comparez aussi le support, la gestion des incidents et les responsabilités de rapprochement plutôt que le seul nombre de lignes de code nécessaires au démarrage."
    ] },
    { title: "Analyser les devises de règlement", paragraphs: [
      "Le prix affiché au client et la devise créditée au marchand peuvent différer. Lorsque le parcours prévoit une conversion, conservez le devis initial et les données de règlement. Ne présentez pas le montant net comme égal au montant brut diminué d’un tarif supposé. Les frais et les règles de conversion doivent être vérifiés dans la configuration applicable. Pour votre comptabilité, rapprochez les mouvements par référence et devise afin de ne pas comparer directement des montants HTG et USD."
    ] },
    { title: "Comparer l’expérience de confirmation", paragraphs: [
      "Une confirmation peut dépendre d’une autorisation bancaire, d’un transfert mobile ou d’un rapprochement effectué par le fournisseur. L’interface doit expliquer au client ce qu’il doit faire sans promettre une durée non vérifiée. Votre serveur doit conserver un état d’attente et traiter les événements authentifiés. Si le client revient avant la confirmation, affichez cet état plutôt qu’un succès définitif. Cette règle fonctionne pour plusieurs moyens et protège la commande contre les retours de navigation trompeurs."
    ] },
    { title: "Évaluer les contraintes de sécurité", paragraphs: [
      "Pour les cartes, utilisez des champs sécurisés hébergés par le prestataire prévu par votre intégration. Ne collectez pas les numéros complets ou les cryptogrammes dans les journaux de votre application. Pour les portefeuilles mobiles, ne demandez pas le code secret du client. Protégez les clés serveur et vérifiez les signatures des notifications. L’externalisation d’une partie du paiement réduit certains risques, mais ne remplace pas les obligations de sécurité et de conformité de votre entreprise."
    ] },
    { title: "Construire une grille de décision", paragraphs: [
      "Listez les pays de vos clients, les devises nécessaires, les moyens réellement activables et les personnes responsables du support. Vérifiez les conditions de règlement et les procédures de remboursement ou de contestation pour chaque solution. Demandez une validation de votre modèle d’activité lorsque le prestataire l’exige. Enfin, testez le parcours complet avec une commande de développement : création, redirection, notification, déduplication et rapprochement. Une comparaison utile porte sur ces étapes, pas seulement sur les logos affichés."
    ] },
  ],
};

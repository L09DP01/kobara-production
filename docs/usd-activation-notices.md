# Annonce d'activation du compte USD

Appliquer la migration `20261219120000_usd_activation_notices.sql` avant d'utiliser les bascules pour une nouvelle annonce. Elle ne modifie aucun solde, n'active aucun paiement et ne déclenche aucun envoi rétroactif.

Le passage de l'accès USD global de désactivé à activé enregistre les marchands actifs nouvellement éligibles. L'activation individuelle enregistre uniquement le marchand concerné si son accès n'était pas déjà disponible. Les comptes de démonstration, suspendus ou fermés sont exclus. Une adresse normalisée et un marchand ne peuvent être enregistrés qu'une fois, y compris après désactivation puis réactivation.

Le traitement commence après la réponse administrative. Le cron horaire merchant-activation traite le reste de la file par lots. Les e-mails transactionnels utilisent la charte existante de Kobara. Ils annoncent l'accès à la configuration USD, pas l'approbation de l'encaissement carte.

Une ligne `accepted` indique l'acceptation par le fournisseur, pas la remise dans la boîte de réception. Les états `sending` bloqués et `review` nécessitent un examen des journaux avant toute reprise : aucun renvoi automatique d'un résultat ambigu.

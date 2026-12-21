# Sandbox et mise en production

## Sandbox

Les clés, paiements, sessions et secrets de webhook de test sont distincts de la production. La lecture unitaire et la création de sessions acceptent les clés de test pour des paiements du même environnement. Le POST historique de création ne constitue pas une API publique de création Sandbox : préparez un paiement via les parcours de test existants.

Vérifiez sur des commandes dédiées : statut en attente, refus, reprise, 3D Secure, fermeture de la modale, retour et webhook dupliqué. Testez Apple Pay et Google Pay sur des appareils réellement éligibles. Un test UI simulé ne prouve pas un débit sandbox.

## Production

Vérifiez l’éligibilité du compte et les moyens autorisés, les origines HTTPS, les retours et les secrets associés à la production. Conservez la clé côté serveur, limitez son périmètre, et persistez la clé d’idempotence par tentative. Configurez une vérification serveur du montant, de la devise, de l’environnement et de l’état avant toute livraison.

## Frais et limites carte

Le code applique par défaut **3,5 % + 0,80 USD**, sauf surcharge de configuration. Le forfait de **1 USD** n’a pas été confirmé pour la production. Le brut est le montant traité ; les frais sont déduits pour obtenir le net marchand. Pour un montant HTG traité en USD, le serveur applique le taux configuré, sans taux public fixe à répliquer. Le montant traité et la conversion éventuelle sont affichés avant confirmation.

Le montant traité doit dépasser les frais et respecter les contraintes du prestataire, les limites du plan et celles du compte. Ne supposez pas de minimum universel. Les estimations de création ne remplacent pas les montants confirmés.

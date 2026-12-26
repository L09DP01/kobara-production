# Disponibilité des moyens de paiement

Dans les réglages marchands, les cartes, Apple Pay et Google Pay ont chacun leur propre autorisation. Les préférences ne garantissent ni l’activation du fournisseur dans l’environnement, ni la compatibilité du navigateur.

| Signal | Signification |
| --- | --- |
| `data.available_methods` lors d’une création unifiée ou carte | Options retenues côté serveur selon la configuration, l’environnement et le filtre demandé. Ce n’est pas un test de portefeuille ni un état de santé du fournisseur. |
| `kobara.paymentMethods.list()` dans le navigateur | Catégories disponibles pour la session ; l’entrée `card` contient `options` avec les cartes et portefeuilles utilisables. |
| Affichage dans la modale | Confirmation de disponibilité du portefeuille par Stripe dans le contexte courant. |

N’annoncez pas Apple Pay ou Google Pay sur la seule base du modèle d’appareil, du navigateur ou de la réponse de création. Le compte de paiement, la devise, l’environnement, le domaine HTTPS et son enregistrement chez Stripe, les permissions de paiement de l’iframe et la configuration du portefeuille peuvent influer. Les boutons s’affichent seulement si l’option est autorisée et que Stripe la signale. Sans option carte ou portefeuille utilisable, la catégorie disparaît.

En cas de panne fournisseur, même une option éligible peut échouer après sélection. Consultez les [erreurs](/docs/errors).
PayPal n'est proposé que lorsque le compte marchand l'autorise et que la configuration serveur PayPal Live est disponible. L'absence de ces identifiants ne désactive pas le compte USD ni les cartes Stripe.

Stripe Link peut être proposé par le formulaire carte officiel, si Link est activé pour le compte Stripe et que le client est éligible. Il reste dans la modale carte des liens de paiement et des intégrations SDK, sans catégorie principale distincte.

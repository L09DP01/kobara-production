# Disponibilité des moyens de paiement

Dans les réglages marchands, les cartes, Apple Pay et Google Pay ont chacun leur propre autorisation. Les préférences ne garantissent ni l’activation du fournisseur dans l’environnement, ni la compatibilité du navigateur.

| Signal | Signification |
| --- | --- |
| `data.available_methods` lors d’une création unifiée ou carte | Options retenues côté serveur selon la configuration, l’environnement et le filtre demandé. Ce n’est pas un test de portefeuille ni un état de santé du fournisseur. |
| `kobara.paymentMethods.list()` dans le navigateur | Catégories disponibles pour la session ; l’entrée `card` contient `options` avec les cartes et portefeuilles utilisables. |
| Affichage dans la modale | Confirmation de disponibilité du portefeuille pour la session en cours. |

N’annoncez pas Apple Pay ou Google Pay sur la seule base du modèle d’appareil, du navigateur ou de la réponse de création. Les boutons sont affichés par Kobara uniquement si le moyen est activé, autorisé et compatible avec la session, l’appareil et le navigateur. Sans option carte ou portefeuille utilisable, la catégorie disparaît.

En cas de panne fournisseur, même une option éligible peut échouer après sélection. Consultez les [erreurs](/docs/errors).
PayPal est proposé uniquement lorsqu'il est autorisé et disponible pour votre compte. Si un moyen n'est pas disponible, utilisez un autre moyen retourné par Kobara.

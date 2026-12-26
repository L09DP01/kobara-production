# Erreurs API et SDK

Lisez d’abord le statut HTTP, puis `code` s’il existe. La création historique utilise généralement `error` comme texte ou identifiant ; les sessions et la lecture unitaire mettent leurs codes dans `error`. Il n’existe pas d’enveloppe universelle `error.type/code/param`. Le SDK peut masquer le détail HTTP derrière un message client générique.

## Création et liste de paiements

| HTTP | Code ou valeur exacte de `error` lorsqu’il n’y a pas de code | Cause et action | Reprise |
| --- | --- | --- | --- |
| 400 | `Invalid JSON body`, `Validation Error` | JSON invalide ou champs invalides, par exemple montant non positif ou devise hors HTG/USD. Lire `details` s’il est présent. | Corriger d’abord |
| 400 | `IDEMPOTENCY_KEY_REQUIRED` | Ajouter l’en-tête requis et conserver cette clé pour cette tentative. | Oui, après correction |
| 400 | `redirect_not_allowed`, `payment_methods_requires_checkout` | Corriger l’URL HTTPS/origine ou retirer le filtre d’une requête fournisseur directe. | Après correction |
| 401/403 | Pas de code universel d’authentification | Clé absente, invalide, non autorisée ou environnement non accepté. Vérifier la clé et ses permissions côté serveur. | Pas en boucle |
| 403 | `kyc_required`, `SUBSCRIPTION_EXPIRED`, `payment_limit_reached`, `PAYMENT_LIMIT_REACHED`, `DEVELOPER_INTEGRATION_LIMIT_REACHED` | Vérification, abonnement, quota ou limite d’intégration. Vérifier le compte et le plan. | Après résolution |
| 403 | `PAYMENT_METHOD_NOT_ENABLED` | Aucun choix autorisé pour la demande ou méthode désactivée. | Après résolution |
| 403 | `USD_ACCOUNT_INACTIVE` | Compte USD non actif ou indisponible. | Après résolution |
| 409 | `idempotency_key_conflict` | Clé déjà associée à une autre requête ou opération en cours. Rapprocher la tentative ; ne pas changer de clé pour contourner le conflit. | Même corps et même clé si reprise de la même tentative |
| 429 | `RATE_LIMIT_EXCEEDED` | Ralentir et respecter `Retry-After` lorsqu’il est fourni. | Oui, avec attente |
| 500/503 | `Internal Database Error`, `Internal Server Error`, `redirect_configuration_unavailable` | Erreur transitoire possible ; rapprocher la tentative avant reprise. | Bornée, même clé |
| 400/502 | `PAYMENT_PROVIDER_UNAVAILABLE` | Routage ou initialisation fournisseur impossible. Vérifier l’état et la demande avant tout nouvel essai. | Après vérification, bornée avec la même clé |
| 503 | `PAYPAL_UNAVAILABLE` | PayPal temporairement indisponible. Si `data.id` est présent, vérifier le statut du paiement créé avant une nouvelle tentative. | Vérifier la tentative ; la même clé restitue la réponse enregistrée |

```json
{"status":"error","error":"payment_method_not_enabled","code":"PAYMENT_METHOD_NOT_ENABLED","message":"Ce moyen de paiement n'est pas activé pour ce compte."}
```

Exemple HTTP 503 pour une création PayPal dont l'identifiant est déjà connu :

```json
{"status":"error","code":"PAYPAL_UNAVAILABLE","error":"paypal_unavailable","message":"PayPal est temporairement indisponible.","data":{"id":"10000000-0000-4000-8000-000000000001"}}
```

Conservez cet identifiant. Vérifiez le statut par la lecture unitaire avant de décider d'une nouvelle tentative. Dans votre interface client, affichez un message simple. Ne publiez pas la réponse d'erreur brute du serveur.

## Sessions, widget et lecture unitaire

| HTTP | Valeur de `error` | Cause et action | Reprise |
| --- | --- | --- | --- |
| 400 | `INVALID_SESSION_REQUEST`, `INVALID_ORIGIN`, `INVALID_PAYMENT` | Corriger le corps, l’origine HTTPS ou l’identifiant du paiement. | Après correction |
| 401 | `SECRET_KEY_REQUIRED`, `UNAUTHORIZED` | Utiliser la clé serveur et la portée requise dans le bon environnement. | Après correction |
| 403 | `ORIGIN_NOT_AUTHORIZED`, `METHOD_NOT_AUTHORIZED`, `WIDGET_NOT_AUTHORIZED` | Vérifier le domaine approuvé, la configuration et l’appartenance du widget. | Après résolution |
| 404 | `PAYMENT_NOT_FOUND` | Paiement inexistant ou inaccessible pour ce marchand et cet environnement. | Non sans correction |
| 404 | `SESSION_UNAVAILABLE`, `WIDGET_UNAVAILABLE` | Session ou widget inaccessible : vérifier le jeton, l’origine, l’expiration et l’état. Une session expirée n’a pas de code public distinct sur ces routes. | Relire la commande avant de relancer |
| 409 | `PAYMENT_NOT_AVAILABLE`, `PAYMENT_METHOD_UNAVAILABLE`, `SESSION_CONFLICT` | Paiement expiré ou non payable, méthode indisponible ou configuration différente pour la même association. | Pas en boucle |
| 429 | `RATE_LIMIT` | Trop de créations de sessions. | Oui, avec attente |
| 503 | `SESSION_CONFIGURATION_REQUIRED`, `SESSION_STORAGE_UNAVAILABLE`, `SESSION_INITIALIZATION_UNAVAILABLE`, `CHECKOUT_UNAVAILABLE`, `PAYMENT_READ_UNAVAILABLE` | Service de session ou de lecture indisponible. Si cela persiste, contacter le support. | Reprise bornée, sauf configuration à résoudre |

```json
{"error":"SESSION_UNAVAILABLE"}
```

## Carte, SDK et réseau

Le SDK n’expose pas un catalogue stable de codes pour carte refusée, fonds insuffisants, carte expirée ou incident réseau. Ces causes ne doivent pas être déduites en analysant le texte affiché dans la modale. Le message générique de démarrage est « Le paiement ne peut pas être ouvert. Vérifiez votre commande avant de réessayer. » ; il est aussi émis via `checkout.error` pour les erreurs couvertes par ce parcours. Une configuration SDK invalide, un conteneur introuvable et un appel concurrent peuvent également lever une exception JavaScript.

Pour un refus confirmé, invitez le client à corriger sa carte ou à choisir un autre moyen autorisé. Pour un minimum carte, affichez le retour officiel du checkout plutôt qu’un seuil codé en dur : le montant traité doit dépasser les frais et respecter les contraintes du prestataire. Aucun code public distinct n’est garanti. Pour une interruption réseau ou un résultat inconnu, vérifiez le statut en premier ; ne relancez pas un débit aveuglément. `payment.processing` n’est pas un échec.

## Retraits

Les retraits utilisent une autre enveloppe, avec notamment `SECRET_API_KEY_REQUIRED`, `IDEMPOTENCY_KEY_REQUIRED`, `RATE_LIMIT_EXCEEDED`, `IDEMPOTENCY_KEY_CONFLICT` et `INTERNAL_ERROR`. Les refus de compte, de solde et de fournisseur dépendent du résultat du traitement. Consultez [Retraits](/docs/withdrawals) ; après une réponse ambiguë, n’utilisez pas une nouvelle clé avant rapprochement.

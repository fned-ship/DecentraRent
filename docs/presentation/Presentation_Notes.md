# Notes de présentation orale — DecentraRent

Durée prévue : 15 à 20 minutes. Remplacer les champs entre crochets de la couverture. Les captures de démonstration doivent provenir d’une répétition réelle.

## Diapositive 1 — DecentraRent

À présenter oralement
Présenter le projet et compléter les champs institutionnels. DecentraRent combine une interface Web, une API de métadonnées et un contrat sur Hardhat local.

Point technique
Les NFT sont des fiches numériques du prototype, pas des titres immobiliers.

Transition
Partir du contexte locatif.

Durée cible : 35 secondes.

## Diapositive 2 — Gestion locative et confiance numérique

À présenter oralement
Décrire le problème tel que l’équipe l’a cadré. La blockchain est étudiée pour les opérations où une trace partagée est utile.

Point technique
Contexte de conception, pas une mesure empirique du marché.

Transition
Formuler la question centrale.

Durée cible : 45 secondes.

## Diapositive 3 — Quel niveau de confiance peut-on automatiser ?

À présenter oralement
Lire la question puis ses axes : autorisations, transitions, périodes payées et intégrité des métadonnées.

Point technique
Le hash compare une copie à son ancrage, sans prouver la vérité de l’information.

Transition
Présenter les composants de la solution.

Durée cible : 45 secondes.

## Diapositive 4 — DecentraRent en une vue

À présenter oralement
Résumer le flux. La fiche est préparée dans l’API puis enregistrée par une transaction signée via MetaMask. Les décisions locatives restent on-chain.

Point technique
Le dépôt vaut un mois; l’activation exige dépôt et premier loyer.

Transition
Décliner la solution en objectifs.

Durée cible : 45 secondes.

## Diapositive 5 — Objectifs fonctionnels et techniques

À présenter oralement
Distinguer besoins utilisateurs et choix d’implémentation. Le contrat garde les règles; images et descriptions restent hors chaîne.

Point technique
Le hash détecte les modifications après ancrage.

Transition
Identifier les participants.

Durée cible : 45 secondes.

## Diapositive 6 — Propriétaire et locataire

À présenter oralement
Les permissions sont contextuelles, sans registre de comptes central. Une adresse peut jouer des rôles différents selon le dossier.

Point technique
Les permissions sont vérifiées dans le contrat.

Transition
Montrer les composants.

Durée cible : 50 secondes.

## Diapositive 7 — Composants et échanges

À présenter oralement
L’utilisateur passe par React. MetaMask signe les écritures. L’API valide les métadonnées et MongoDB garde le contenu détaillé.

Point technique
Le contrat reste la source de vérité des identifiants, propriétaires, règles et paiements.

Transition
Présenter la pile technique.

Durée cible : 55 secondes.

## Diapositive 8 — Pile technique du prototype

À présenter oralement
Présenter les technologies par rôle. Le frontend est en JavaScript et le backend en TypeScript.

Point technique
Versions relevées dans le dépôt audité.

Transition
Expliquer le rôle de la blockchain.

Durée cible : 40 secondes.

## Diapositive 9 — Un registre partagé et séquencé

À présenter oralement
MetaMask autorise, le contrat applique les conditions et le réseau enregistre le résultat.

Point technique
Le projet démontre le mécanisme sur une chaîne locale.

Transition
Présenter le contrat principal.

Durée cible : 45 secondes.

## Diapositive 10 — États, paiements et délais

À présenter oralement
L’acceptation crée un accord Pending et réserve le bien. Le locataire active en trois jours avec dépôt et premier loyer; les périodes suivantes se paient dans l’ordre.

Point technique
L’activation est admise à la limite exacte; le défaut après échéance et grâce.

Transition
Suivre un dossier complet.

Durée cible : 60 secondes.

## Diapositive 11 — Une location, huit étapes

À présenter oralement
La demande contient une durée et une version de propriété. L’acceptation invalide les requêtes concurrentes et ouvre la fenêtre d’activation.

Point technique
Le premier loyer est crédité au propriétaire; le dépôt reste engagé.

Transition
Expliquer le lien NFT.

Durée cible : 55 secondes.

## Diapositive 12 — Un identifiant ERC-721 associé à la fiche

À présenter oralement
Le même contrat implémente ERC-721. Le token partage l’identifiant de propriété et le mint accompagne l’enregistrement.

Point technique
Transfert bloqué pendant demande ouverte ou accord Pending/Active. Pas un titre immobilier.

Transition
Distinguer les données on-chain/off-chain.

Durée cible : 55 secondes.

## Diapositive 13 — Répartition On-chain et Off-chain

À présenter oralement
Le contrat garde les champs nécessaires au métier et le hash/URI. MongoDB conserve descriptions et informations d’image. Le frontend rapproche les sources avec propertyId.

Point technique
Les détails hors chaîne dépendent de l’API et de MongoDB.

Transition
Expliquer le contrôle SHA-256.

Durée cible : 50 secondes.

## Diapositive 14 — SHA-256 détecte une modification

À présenter oralement
Les métadonnées sont normalisées puis sérialisées de façon canonique avant SHA-256. L’API compare l’empreinte recalculée au hash on-chain. Les fichiers image sont aussi hachés.

Point technique
Les montants restent des chaînes en wei pour éviter les erreurs flottantes.

Transition
Présenter les protections.

Durée cible : 55 secondes.

## Diapositive 15 — Protections par couche

À présenter oralement
Le contrat valide rôles, montants et état. Les retraits suivent checks-effects-interactions avec ReentrancyGuard. MetaMask signe les écritures.

Point technique
La revue documente deux corrections. Aucun audit externe ou preuve formelle n’est revendiqué.

Transition
Quantifier les validations.

Durée cible : 55 secondes.

## Diapositive 16 — Résultats vérifiés sur le dépôt

À présenter oralement
Hardhat a exécuté 52 tests; le backend, 17. Smoke test et vérification locale ont réussi. Le frontend passe oxlint et build de production.

Point technique
Pas de framework UI. Les tests backend utilisent un dépôt en mémoire et ne valident pas MongoDB réel.

Transition
Présenter le scénario de démonstration.

Durée cible : 60 secondes.

## Diapositive 17 — Scénario de démonstration

À présenter oralement
Utiliser ce conducteur. Observer le parcours sur le nœud local puis vérifier le lien NFT et hash dans l’API. Ajouter une capture uniquement après une répétition réelle.

Point technique
Transactions uniquement avec ETH de test.

Transition
Présenter les limites.

Durée cible : 50 secondes.

## Diapositive 18 — Périmètre et limites actuels

À présenter oralement
Le dépôt vise une démonstration locale. La validation finale ne s’est pas faite avec une base MongoDB réelle et aucun test d’interface bout en bout n’existe.

Point technique
Les historiques non paginés limitent l’échelle.

Transition
Présenter les améliorations futures.

Durée cible : 55 secondes.

## Diapositive 19 — Prochaines étapes possibles

À présenter oralement
Les suites possibles incluent tests navigateur, base de test, indexation et revue indépendante avant réseau public.

Point technique
Ces fonctions ne sont pas incluses comme réalisées.

Transition
Conclure sur les apports démontrés.

Durée cible : 45 secondes.

## Diapositive 20 — Conclusion

À présenter oralement
Résumer le cycle contractuel, les paiements traçables, le NFT et le contrôle d’intégrité. Remercier le jury et ouvrir les questions.

Point technique
Le prototype reste local et sans effet juridique.

Transition
Répondre en séparant fonctions, limites et perspectives.

Durée cible : 40 secondes.

## Références internes utilisées

- README.md et docs/phase1-specification.md
- blockchain/contracts/DecentraRent.sol
- docs/phase4-testing-and-security.md
- docs/phase5-backend-and-data-integrity.md
- docs/phase6-property-nft.md
- docs/phase7-frontend-integration.md
- Aucun document de Phase 8 ou Phase 9 n’existe dans le dépôt audité.

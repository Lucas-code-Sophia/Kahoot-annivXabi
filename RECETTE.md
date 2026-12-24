# Recette de Plein Phare

## Périmètre

Tests sur Linux, Node 24, Chromium local piloté par Playwright, serveur et navigateurs sur la même machine limitée à deux cœurs. Les horloges accélérées utilisent le même code de transition que la soirée. La première manche du test de bout en bout utilise le temps réel. Les suivantes avancent artificiellement à travers la lecture. Les résultats restent à confirmer en salle.

## Exécution

| Commande | Résultats observés |
| --- | --- |
| npm run build | TypeScript strict et Vite réussis. Manifeste, icônes, licences et service worker générés. |
| npm test | 7 groupes réussis. Banques de 11, 12 et 30, source répétée, instantané, confidentialité, temps de réponse, doublons, absence de vote, passage du rang 6 au rang 1, égalités, solo, duo, relance et CSV. |
| npm run integration | Accès hôte refusé à l’invité, concurrence de versions, refus de démarrer à 11 questions, doublon de commande, pseudo réservé, récupération à usage unique, vote concurrent identique, véritable arrêt et redémarrage du processus sur SQLite, code invalidé après fermeture. |
| npm run e2e | Hôte et deux invités Chromium, entrée manuelle et URL préremplie, deux et quatre choix dans le même ordre, confirmation après rechargement, 12 corrections, classement, podium, retour au même code, puis création d’une 31e question via /admin. |
| npm run charge | Trois parties successives avec 12 contextes, puis trois avec 20. Sur les 72 manches, les compteurs correspondent exactement aux réponses admises et les totaux personnels à la somme des gains. |
| npm run render | Une manche en pages Chromium isolées par taille de groupe. Mode réduit, son coupé, rechargement de l’hôte, téléphone mis hors ligne cinq secondes entre solution et classement. |

## Latences locales

Le test de charge emploie les sessions HTTP de contextes Playwright indépendants. Les envois d’une manche sont simultanés. Il vérifie la réception serveur et ne mesure pas l’affichage.

| Effectif | Réponses par partie | p95 partie 1 | p95 partie 2 | p95 partie 3 |
| --- | ---: | ---: | ---: | ---: |
| 12 | 144 | 282 ms | 56 ms | 100 ms |
| 20 | 240 | 143 ms | 72 ms | 265 ms |

Soit 1 152 réponses admises sur 1 152 attendues. Une première série sans autre tâche lourde avait donné des p95 entre 30 et 86 ms.

Le parcours isolé avec une TV et deux invités a donné un écart de 12 ms entre les ouvertures, un retour local de 8,5 ms et une confirmation du premier vote en 32,8 ms. Ce sont des mesures ponctuelles des mutations DOM. Elles ne représentent ni un percentile ni le moment physique où les pixels changent.

## Pièces jointes

Le dossier preuves contient les captures du salon, de la manche, de l’attente, de la solution, du classement et de la finale. Les captures proviennent de plusieurs tirages. Les tailles utilisées sont 320 × 568, 390 × 844, 844 × 390, 1280 × 720 et 1920 × 1080. Les QR des captures pointent vers le serveur temporaire de test. La vidéo manche.mp4 reconstitue 30 images du navigateur à leur cadence de capture sur environ 7,7 secondes, de la lecture à la correction. Elle est muette et ne démontre pas une cadence de 60 images par seconde.

## Limites et contrôle en salle

- Vérifier le QR HTTPS au fond de la salle et le contraste sur la télévision réelle. Faire un essai à deux avec un appareil sur le réseau mobile.
- Tester Safari iOS et Chrome Android physiques, l’installation, la reprise après veille et les gestes tactiles. Les vues Playwright sont des formats de navigateur, pas des appareils physiques.
- Les déclenchements Web Audio ont été exécutés dans Chromium sans nouvelle erreur après correction du compte à rebours. La sortie HDMI, le niveau de la basse et le mixage avec les conversations nécessitent une écoute sur place.
- Les captures échantillonnent les mises en page. Elles ne garantissent pas toutes les combinaisons de 20 pseudos de longueur maximale, d’égalités ou de zoom. L’aperçu d’administration utilise des largeurs indicatives et un avertissement selon le nombre de caractères.
- Le serveur utilise un document de salon SQLite dans une transaction locale. Les contraintes métier sont majoritairement applicatives. Ne pas lancer plusieurs répliques ni partager la base entre plusieurs serveurs.
- La banque réelle et le format du formulaire n’étaient pas fournis. Le test d’import couvre du contenu fictif. Faire contrôler chaque solution par l’organisateur.

## Pages simultanées et points de vigilance

Dans la dernière série complète en mode mouvement réduit et son coupé, une TV et tous les téléphones étaient rendus dans Chromium en même temps sur la machine de test. Chaque invité a répondu une fois. Le script relève la présence des touches, du texte « Envoi… » et de la confirmation dans le DOM. La reprise après cinq secondes hors ligne a réussi dans les deux groupes.

| Invités | Écart des ouvertures | Retour local maximal | Confirmation affichée p95 |
| --- | ---: | ---: | ---: |
| 12 | 81 ms | 4 751 ms | 4 874 ms |
| 20 | 128 ms | 150 ms | 1 099 ms |
| Cible en salle | < 300 ms | < 100 ms | < 600 ms |

Ces essais ne valident pas les deux seuils de retour sur téléphone. La forte variabilité entre séries et la concurrence pour deux cœurs ne permettent pas de prédire une latence sur téléphones indépendants. Pendant le développement, un parcours a aussi expiré au milieu d’une capture lorsque Docker et l’autre test Chromium s’exécutaient simultanément. Le parcours isolé a ensuite réussi. Éviter les compilations pendant la soirée.

Le test de charge mixte se relance avec `DEVICE=1 npm run charge`. Il conserve un véritable écran Chromium par groupe et utilise des sessions HTTP pour les autres joueurs. Il mesure 36 gestes sur cet écran par effectif. Cette variante aide à isoler le coût du rendu de multiples écrans sur la même machine.

**Recommandation pour la répétition** — faire jouer deux téléphones sur les réseaux prévus, puis refaire une manche à effectif réel. Si le décalage se remarque, créer le salon sans prime de rapidité.

**Contrôle QR** — ZXing-C++ a décodé les captures salon.png, salon-12.png et salon-20.png. Les trois chemins obtenus sont /join/614137, /join/089106 et /join/081692. Les zéros initiaux sont conservés. Le scan optique à distance reste à vérifier.

## Conteneur

Construction Docker réussie. Le certificat public du proxy a été fourni temporairement au moment de npm ci. Après correction des droits sur les fichiers copiés, le serveur s’est lancé sous l’utilisateur node dans un conteneur sans réseau externe. Les requêtes locales vers /admin, /host, /play, /join/000012, /manifest.webmanifest et /sw.js ont renvoyé HTTP 200 et des contenus non vides. Aucun domaine public ni certificat de production n’a été configuré.

## Résultat de la charge mixte isolée

Après ajout d’une attente explicite du serveur temporaire dans les scripts de recette, les six parties ont abouti. Sur l’écran Chromium observé, les 36 gestes dans un salon de 12 ont donné un maximum local de 75 ms et un p95 de confirmation de 157,9 ms. À 20 joueurs, les 36 gestes ont donné respectivement 99,1 ms et 196,9 ms. Ce résultat valide les cibles pour cette configuration précise. Il ne lève pas la réserve sur la charge de 20 écrans simultanés ni sur le Wi-Fi de la fête.

## Mise à jour disco-funk

Les neuf tests unitaires couvrent notamment 600 caractères, la lecture manuelle et automatique, les séries sans bonus, les ex æquo et la remise à zéro. Le test Chromium a parcouru 12 manches avec deux joueurs, les trois distinctions et la revanche. Les captures prix proviennent de cette session locale. La capture podium-trio utilise un classement simulé à cinq joueurs. Sur le format 320 × 568, le texte de la longue question défile au-dessus des quatre choix. Le test de charge local a joué trois parties à 12 puis trois à 20, soit 1 152 réponses. Ces mesures locales ne préjugent pas de la qualité du réseau de la salle.

## Deux manches spéciales

Les 11 tests unitaires incluent le placement des deux annonces, la confidentialité, le retour en cours de manche, les votes répétés, les erreurs avant la première bonne réponse, les votes à la même milliseconde et les deux modes de calcul de la base. Le test Chromium vérifie les deux annonces sur trois écrans et attend la lecture avant de répondre. Les captures bonus sont issues de ce test. Les tests d’intégration et de charge ont également été rejoués avec les deux manches spéciales.

## On a les preuves !

Les 12 tests unitaires incluent la fin de partie après une preuve. Le test `npm run proofs` utilise Chromium, une base temporaire, une icône de l’application et une mire vidéo verticale de huit secondes générée par FFmpeg. Il vérifie le chargement en plusieurs morceaux, un lien direct simulé, le retrait, le redémarrage du serveur, les droits des joueurs, l’annonce, la projection et le retour au classement. Les tests d’intégration, de partie complète et de charge restent applicables aux questions sans preuve.

# Plein Phare

Quiz d’anniversaire privé, pour un ordinateur et 1 à 20 téléphones. Interface en français. Aucune inscription des invités. Un seul organisateur et un seul salon actif par instance.

## Démarrer

Utiliser Node 24.22 ou ultérieur de la série 24 et npm 11. Le serveur lit directement les fichiers TypeScript. Depuis le répertoire du projet, pour une première installation sur Linux ou macOS, dans un répertoire sans .env existant, lancer

```sh
npm ci
cp -n .env.example .env
chmod 600 .env
openssl rand -hex 24
```

Reporter la chaîne générée après HOST_PASSWORD= dans .env et la conserver en lieu sûr. Ce mot de passe crée l’accès unique de l’hôte. Ne jamais le donner aux joueurs. Pour changer le mot de passe, modifier .env, se déconnecter et redémarrer. Le changement de HOST_PASSWORD invalide les anciennes sessions hôte. Pour une empreinte scrypt, utiliser encodePassword de password.ts et conserver uniquement son résultat dans HOST_PASSWORD. Les données de démonstration sont créées seulement si la base est vide.

```sh
npm run build
npm start
```

Ouvrir http://localhost:3000/admin pour la banque, http://localhost:3000/host pour la projection, http://localhost:3000/play pour la saisie manuelle. Entre deux changements de code, refaire le build et redémarrer. Ne jamais exposer le dossier source sur un serveur statique. Le serveur Node sert uniquement dist et l’API. Le QR reprend exactement l’origine de la page TV. Sur réseau privé de confiance, ouvrir la TV via le nom ou l’adresse LAN de l’ordinateur, jamais localhost pour un autre appareil. HTTP ne chiffre pas les échanges. Utiliser HTTPS pour la soirée et pour l’installation PWA. Aucun besoin d’application native.

## Banque privée

La section « Préparer la soirée » propose le CSV modèle et la sauvegarde JSON. Sauvegarder avant toute opération de masse. Les 30 exemples sont inventés. Les dépublier en un clic avant le vrai tirage. Le fichier du formulaire réel reste à fournir.

1. Charger un CSV UTF-8 séparé par virgules ou points-virgules. Associer les en-têtes. Une colonne question seule crée des brouillons. Utiliser un identifiant stable pour mettre à jour une question. Les noms inconnus sont listés avant validation. Les numéros désignent les enregistrements, en-tête compris.
2. Corriger les lignes rejetées dans le fichier et recharger. La validation enregistre le lot entier. Aucun résultat de vote ne sert de solution. Vérifier les accents, homonymes, lettres correctes et durées.
3. Compléter les brouillons dans Questions, puis cocher Publiée. L’archivage d’un prénom nécessite de le retirer de chaque référence, brouillons compris. Les modifications pendant le jeu s’appliquent au tirage suivant.
4. Pour restaurer, charger le JSON sauvegardé dans le même champ et confirmer le remplacement intégral de la banque. Pour une sauvegarde complète, arrêter le serveur, copier party.sqlite en lieu sûr, puis redémarrer. Pour une restauration complète, arrêter le service, déplacer la base actuelle et ses éventuels fichiers annexes vers une archive privée, placer la copie sous le nom configuré dans DB et redémarrer. Une copie contient aussi des sessions privées.

## Règles et exploitation

Les paramètres partagés sont dans config.ts. Douze questions distinctes sont tirées à chaque départ. Une même série peut revenir. Le serveur Node gère l’horloge, la durée de lecture, la clôture, le calcul et le classement. Une bonne réponse vaut de 500 à 1 000 points de base. Désactiver « Points de base selon la rapidité » fixe cette base à 1 000 points. Les départages se font par nombre de bonnes réponses puis temps cumulé des bonnes réponses. Les égalités complètes partagent le rang.

Chaque tirage comporte deux questions spéciales. L’une arrive entre la troisième et la sixième question, l’autre entre la huitième et la onzième. Leur ordre est aléatoire. Une annonce de cinq secondes précède le temps de lecture normal. « Question double » double les points de chaque bonne réponse. « Réflexe éclair » double uniquement les points de la première bonne réponse enregistrée par le serveur. En cas de réception à la même milliseconde, le premier vote valide traité l’emporte. Les deux règles restent actives avec une base fixe. Les mauvaises réponses et les absences de réponse valent toujours zéro. Le multiplicateur est appliqué après arrondi. La correction dévoile le bénéficiaire du bonus éclair.

Les questions et anecdotes acceptent chacune 600 caractères. La lecture précède le chronomètre de réponse. Le mode automatique retient le plus grand nombre entre la longueur du texte et cinq fois le nombre de mots. Les seuils de 65, 100, 140 et 190 donnent respectivement 3, 5, 8 et 12 secondes. Au-delà, compter 13 caractères par seconde avec arrondi supérieur et un plafond de 60 secondes. La colonne CSV facultative lecture permet de fixer une durée de 3 à 60 secondes. Si secondes est vide, le délai de réponse proposé est de 15, 20 ou 30 secondes selon la longueur. On peut aussi choisir 10 secondes.

À partir de trois bonnes réponses consécutives, les séries sont signalées sans prime. Après le podium, l’hôte peut lancer « Les distinctions » et passer de prix en prix. L’Encyclopédie récompense le plus de réponses justes, La Remontada le plus grand gain de places sur une manche après le premier classement et La Gâchette la réponse juste la plus rapide. Les ex æquo partagent le prix. Un prix sans résultat admissible reste vacant.

SQLite est privé au processus. La migration 001.sql crée automatiquement le stockage transactionnel du salon et de la banque. Le serveur sérialise chaque mutation par BEGIN IMMEDIATE. Il conserve les réponses par siège dans chaque manche et en déduit les scores. La lecture rattrape les échéances dépassées. Les cookies HttpOnly SameSite strict lient les sièges aux navigateurs. Les contrôles sont dans server.ts et model.ts. Le flux SSE signale un changement ou un compteur, les détails autorisés reviennent par POST. Les solutions restent dans la projection privée jusqu’à la correction. Les ressources statiques sont précachées par le service worker généré après le build. Une mise à jour peut nécessiter un rechargement au salon.

Le bouton Fermer efface immédiatement le salon et invalide les sièges. Sans fermeture, le salon expire 24 h après sa création, avec purge toutes les 15 secondes tant que le serveur tourne. Les cookies expirent séparément. La banque demeure. En cas de perte du téléphone, générer un code de reprise dans /admin, hors projection. Le joueur saisit le code du salon, puis choisit « Reprendre ma place ». Après utilisation, l’ancien accès au siège est révoqué.

## Mise en ligne privée

Utiliser une machine persistante avec HTTPS, un seul processus et un volume local durable. Les hébergements purement statiques ou serverless sans disque permanent ne conviennent pas. Exemple avec Docker et Caddy 2 installés sur un serveur Linux. Pointer le DNS du domaine vers le serveur. Autoriser les ports TCP 80 et 443. Remplacer le nom d’exemple et préparer .env comme ci-dessus.

```sh
docker build -t plein-phare .
docker volume create phare-data
docker run -d --name phare --restart unless-stopped --env-file .env -e SECURE_COOKIE=1 -e DB=/data/party.sqlite -e PORT=3000 -v phare-data:/data -p 127.0.0.1:3000:3000 plein-phare
QUIZ_DOMAIN=quiz.exemple.fr caddy run --config ./Caddyfile --adapter caddyfile
```

Caddy doit pouvoir écouter sur les ports indiqués. Pour un usage permanent, configurer la même variable dans le service Caddy. Ne pas mettre en cache /api ni tamponner le flux /api/live. Vérifier le certificat, les liens directs, la persistance après redémarrage et la reprise avant d’inviter le groupe. Aucun déploiement n’est effectué par les tests.

## Recette reproductible

Chromium doit être installé dans /usr/bin/chromium ou indiqué par la variable CHROMIUM. Les tests lancent des serveurs temporaires sur les ports 3377 à 3380 et des bases en mémoire. Utiliser un environnement de test isolé. Le harnais d’horloge n’entre pas dans le serveur livré.

```sh
npm run build
npm test
npm run integration
npm run e2e
npm run charge
npm run render
```

Le parcours e2e écrit dans preuves et affiche le chemin des images successives de la première manche. Le test charge utilise les clients HTTP de contextes Playwright distincts. Le test render ouvre réellement les pages Chromium. Voir RECETTE.md pour les résultats et SOIREE.md pour la conduite.

## Créations et licences

Les 24 dessins SVG, le décor et les pictogrammes sont créés dans art.tsx et main.tsx. Les icônes PNG représentent le même éclat de lumière original. Les deux enregistrements originaux générés avec Sound sont inclus dans public. Web Audio joue les extraits disco-funk de toit-v1.mp3 et les effets de fete-v1.mp3 selon l’horloge du jeu, sur la projection uniquement. Les fontes Fredoka et Inter viennent des paquets Fontsource sous licence SIL Open Font License. Le build copie les deux licences dans dist. Les dépendances et leurs versions sont dans package-lock.json.

## Les preuves

Dans Administration → Questions → Modifier, choisir les fichiers ou importer un lien direct HTTPS autorisé par le serveur source (CORS). L’import passe par le navigateur sans transmettre les cookies du site source. Pour une page de partage, récupérer le fichier original autorisé puis l’ajouter localement. Vérifier l’aperçu, ajuster l’ordre, puis enregistrer la question. Le CSV préserve les médias si l’identifiant est conservé.

- Jusqu’à huit fichiers par question, 80 Mo par original, deux minutes par vidéo. Images JPEG, PNG et WebP converties en JPEG de 2 048 px maximum. Vidéos MP4, MOV et WebM compatibles converties en MP4 H.264/AAC de 1 280 px maximum. La taille optimisée est limitée à 32 Mo par fichier. La conversion dépend des codecs et des ressources disponibles.
- Installer FFmpeg et FFprobe avec libx264 pour les envois locaux et le test `npm run proofs`. Le conteneur Railway les installe automatiquement. Conserver la route /api/media/:id du proxy Vercel. Les transferts se font par morceaux de 2 Mio.
- La base SQLite contient les fichiers optimisés. Les originaux temporaires sont effacés après conversion. Les envois interrompus expirent après 15 minutes. Les médias non référencés par la banque ou une partie sont nettoyés toutes les dix minutes dès qu’ils ont plus de 24 heures. Une sauvegarde JSON conserve les références et nécessite la même base. Pour conserver les fichiers, sauvegarder SQLite et garder les originaux séparément.
- Seul un navigateur connecté comme hôte peut récupérer les fichiers. Les joueurs ne reçoivent aucun identifiant de média. Le grand écran précharge les preuves de la question courante en mémoire. Les médias ne sont pas inclus dans le cache hors ligne. Prévoir une connexion pendant la partie.

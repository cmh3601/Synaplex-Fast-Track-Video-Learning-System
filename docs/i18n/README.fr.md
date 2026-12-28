<h1 align="center">Synaplex 知萃</h1>

<p align="center"><strong>Lisez vos vidéos. Trouvez la phrase exacte. Gardez l’essentiel.</strong></p>

https://github.com/user-attachments/assets/4384968d-5c6c-4681-9ff7-2bde6ae4409a

<p align="center">
  <a href="../../README.md">English</a> |
  <a href="README.zh-TW.md">繁體中文</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.es.md">Español</a> |
  <b>Français</b> |
  <a href="README.de.md">Deutsch</a>
</p>

![Espace de travail de Synaplex avec une vidéo, son axe vocal et une transcription bilingue](../images/workbench.png)

Les longues conférences sont difficiles à parcourir et plus encore à fouiller. Synaplex est un espace d’étude personnel qui les transforme en texte à lire, à rechercher et à interroger, où chaque phrase renvoie à son moment dans la vidéo. Il fonctionne sur votre ordinateur, avec votre propre clé d’API Gemini, sans compte. Le programme lui-même n’utilise aucun paquet tiers.

> **Version préliminaire.** Développée sur macOS, avec des applications pour Mac et Windows. L’interface, les guides et les réponses existent en **anglais et en chinois traditionnel** ; vous pouvez changer de langue à tout moment dans la barre du haut, les réglages ou le menu de l’application. Les transcriptions gardent la langue d’origine et les sous-titres peuvent être traduits en chinois traditionnel, anglais, japonais ou coréen.

## Ce que vous pouvez faire

| | |
|---|---|
| **Lire au lieu de regarder** | Une vue de lecture pleine page réunit la transcription en chapitres et paragraphes, avec vos notes à leur place. Elle s’enregistre en PDF. |
| **Voir la structure** | Résumé, chapitres, points clés et termes, chacun avec un repère temporel cliquable, également indiqué sur l’axe vocal. |
| **Tout rechercher** | Cherchez à la fois dans les transcriptions, traductions, notes et points clés. Plusieurs mots peuvent se trouver dans des phrases voisines. |
| **Interroger, preuves à l’appui** | Posez une question sur une vidéo et obtenez une réponse qui cite les moments. Joignez l’image actuelle si elle compte. |
| **Étudier phrase par phrase** | Répétez une phrase, élargissez le passage, avancez ligne par ligne et changez la vitesse, le tout au clavier. |
| **Corriger le texte** | Corrigez en écoutant, remplacez un nom partout, fusionnez ou supprimez des lignes, puis annulez au besoin. |
| **Utiliser vos sources** | Fichiers locaux, vidéos YouTube publiques, fichiers Google Drive partagés, liens directs et sous-titres SRT ou VTT. |

## Captures d’écran

Les vidéos, transcriptions et réponses présentées sont des exemples créés pour ce projet. Les captures montrent l’interface en anglais.

| Bibliothèque | Vue de lecture |
|---|---|
| ![Bibliothèque](../images/library.png) | ![Vue de lecture](../images/read.png) |
| **Réponses avec repères** | **Ajouter une vidéo** |
| ![Réponses avec repères](../images/ask.png) | ![Ajouter une vidéo](../images/add.png) |

![Tout rechercher](../images/search.png)

## Démarrage rapide

Il y a trois façons d’utiliser Synaplex. Les fonctions sont les mêmes et tout s’exécute sur votre propre ordinateur.

| Version | S’ouvre dans | Ce qu’il vous faut |
|---|---|---|
| **Application Windows** | Sa propre fenêtre | Windows 10 ou 11 (64 bits). Tout le reste est inclus. |
| **Application Mac** | Sa propre fenêtre | macOS 13.5 ou plus récent, puce Apple. Tout le reste est inclus. |
| **Version web** | Votre navigateur, sous macOS, Windows ou Linux | [Node.js](https://nodejs.org) 24 ou plus récent et [ffmpeg](https://ffmpeg.org) |

### Application Windows

Téléchargez `Synaplex-Setup-<version>-x64.exe` depuis la [dernière version](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest) et ouvrez-le. Aucun droit d’administrateur n’est nécessaire ; Node.js et ffmpeg sont inclus. Votre bibliothèque se trouve dans `%LOCALAPPDATA%\Synaplex\data` et reste en place après une mise à jour ou une désinstallation.

> L’installateur n’est pas signé : Windows SmartScreen peut afficher un avertissement. Choisissez **Informations complémentaires → Exécuter quand même**. Chaque modification est installée et ouverte automatiquement sur une machine de test Windows, mais peu de personnes l’ont encore utilisé sur leur propre PC. En cas de problème, [ouvrez une issue](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/issues).

### Application Mac

Téléchargez `Synaplex-Mac-<version>-arm64.dmg` depuis la [dernière version](https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System/releases/latest), ouvrez-le et faites glisser **知萃** sur Applications. Node.js et ffmpeg sont inclus. Votre bibliothèque se trouve dans `~/Library/Application Support/Synaplex/data` et reste en place si vous mettez à jour ou supprimez l’application.

> L’application n’est pas notariée par Apple : macOS la bloque à la première ouverture. Fermez le message sans placer l’application dans la corbeille, ouvrez **Réglages Système → Confidentialité et sécurité**, faites défiler jusqu’en bas et choisissez **Ouvrir quand même**. Une seule fois suffit. Sur un Mac Intel, utilisez la version web ci-dessous.

Si vous utilisez déjà une application Mac que vous avez compilée, quittez-la d’abord. Copiez tout le contenu du dossier `data/` du projet dans le dossier ci-dessus, puis remplacez l’application. Si vous avez connecté un assistant IA, copiez de nouveau sa commande depuis les réglages.

### Version web

Lancez Synaplex dans un terminal, puis ouvrez http://localhost:4711 dans votre navigateur. Gardez le terminal ouvert pendant l’utilisation ; le fermer arrête Synaplex. Docker n’est pas utilisé.

macOS :

```bash
brew install node ffmpeg
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
npm start
```

Windows : ouvrez PowerShell et installez les outils.

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Git.Git
```

Fermez PowerShell, rouvrez-le, puis téléchargez et lancez Synaplex.

```powershell
git clone https://github.com/cmh3601/Synaplex-Fast-Track-Video-Learning-System.git
cd Synaplex-Fast-Track-Video-Learning-System
node server/index.mjs
```

Linux : installez Node.js, ffmpeg et Git avec votre gestionnaire de paquets, puis exécutez les trois mêmes dernières commandes.

### Première utilisation

1. Ouvrez l’application ou, pour la version web, http://localhost:4711.
2. Allez dans **Settings (Réglages)** et collez une [clé d’API Gemini](https://aistudio.google.com/apikey). Elle est vérifiée auprès de Google, puis enregistrée dans le trousseau macOS ou, sous Windows, chiffrée pour votre compte utilisateur. Sous Linux, elle est enregistrée sans chiffrement dans un fichier de votre dossier utilisateur (`.config/synaplex`).
3. Choisissez **Add video (Ajouter une vidéo)**, puis collez un lien ou déposez un fichier.

Sans clé, vous pouvez lire des vidéos, prendre des notes et charger des sous-titres.

## Mettre à jour

Synaplex cherche une nouvelle version une fois par semaine, et vous pouvez vérifier à tout moment dans **Settings → Updates (Réglages → Mises à jour)**. Rien n’est installé tant que vous n’appuyez pas sur le bouton. Il sauvegarde la base de données, essaie la nouvelle version sur une copie et revient à l’ancienne si elle ne démarre pas. Votre bibliothèque est conservée. Si vous avez modifié le code, vos changements ne sont pas écrasés.

Les applications Mac et Windows téléchargées récupèrent la nouvelle version sur GitHub et vérifient qu’elle est intacte. L’application Mac l’essaie puis se remplace elle-même. L’application Windows se ferme et ouvre l’installateur.

Les versions antérieures à la 1.2.0 n’ont pas cette fonction. Exécutez ceci une fois dans le dossier de Synaplex, puis redémarrez-le :

```bash
git pull
```

## Connecter un assistant IA

Synaplex comprend un serveur MCP en lecture seule. Claude Code, Codex et Gemini (Antigravity CLI) peuvent chercher dans votre bibliothèque et renvoyer au moment exact. La page des réglages donne la commande de chacun. Les assistants ne peuvent rien modifier ni supprimer.

## Clavier

| Touche | Action |
|---|---|
| `Space` | Lecture ou pause |
| `←` `→` | Reculer ou avancer de 5 secondes ; avec `Shift`, chapitre précédent ou suivant |
| `↑` `↓` | Phrase précédente ou suivante |
| `R` | Répéter cette phrase ; `+` et `-` modifient le passage |
| `,` `.` | Ralentir ou accélérer |
| `V` | Bilingue, original ou traduction |
| `N` | Mettre en pause et écrire une note |
| `E` | Vue de lecture |
| `/` | Rechercher dans la bibliothèque |
| `?` | Afficher tous les raccourcis |

## Confidentialité et coût

- Votre bibliothèque reste sur votre ordinateur : dans le dossier `data/` pour la version web, dans `~/Library/Application Support/Synaplex/data` pour l’application Mac ou dans `%LOCALAPPDATA%\Synaplex\data` pour l’application Windows. Sauvegarder ce dossier suffit pour tout conserver, sauf la clé d’API.
- Lors d’une analyse, Google reçoit le son et une copie compressée de la vidéo ; pour YouTube, seulement le lien. Les traductions et les questions envoient le titre et la transcription, et les questions incluent aussi la conversation récente. Les notes et étiquettes ne sont jamais envoyées à Google.
- Avec une clé Gemini gratuite, Google peut utiliser vos envois pour améliorer ses produits. Voir les [conditions de l’API Gemini](https://ai.google.dev/gemini-api/terms).
- La vérification hebdomadaire ne contacte que GitHub et n’envoie rien de votre bibliothèque. Vous pouvez la désactiver dans les réglages.
- L’utilisation est facturée à votre propre clé. Lors d’un test, un cours de 50 minutes a demandé environ 90 secondes et 350 000 jetons avec Gemini Helium.
- **N’installez pas Synaplex sur un serveur public.** Il n’a pas de connexion par compte et n’accepte que votre propre ordinateur.

L’IA peut se tromper. Cliquez sur le repère et vérifiez la source avant de la citer. N’utilisez que des vidéos que vous avez le droit d’utiliser.

## Développement

```bash
npm test
```

Les tests utilisent un faux serveur Gemini : ni clé, ni frais. Le serveur est en Node.js pur, l’interface en JavaScript pur, sans étape de compilation. Les notes de conception sont dans [docs/DESIGN.md](../DESIGN.md) (chinois traditionnel).

Pour créer l’installateur Windows, voir [windows/README.md](../../windows/README.md) (chinois traditionnel).

Pour créer l’application Mac à partir du code, exécutez `app/build.sh` (elle continue d’utiliser ce dossier) ou `app/package.sh` (la version à télécharger).

## Contribuer

**Les pull requests sont les bienvenues. Aidez-moi à perfectionner le système d’apprentissage par la vidéo que je développe.**

Les traductions de l’interface, les tests sous Windows et Linux et de meilleures transcriptions sont particulièrement utiles. Commencez par [CONTRIBUTING.md](../../CONTRIBUTING.md).

L’application Windows a été réalisée par [ottolan0728](https://github.com/ottolan0728). Merci !

## Licence

[MIT](../../LICENSE). Synaplex est un projet indépendant, sans lien avec Google, YouTube, Anthropic ou OpenAI.

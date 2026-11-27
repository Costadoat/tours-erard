# Les Tours Érard — site de la copropriété

Site de la résidence **Les Tours Érard** (https://tours-erard.costadoat.fr) : une partie publique qui présente la résidence, et un espace réservé aux résidents.

- **Partie publique** : l'immeuble, la vie de la résidence, le quartier, une page « Nouvel arrivant » avec le livret d'accueil en PDF.
- **Espace résidents** (sur inscription) : comptes rendus et bulletins, petites annonces (validées par un administrateur), notifications, compte personnel.
- **Commission travaux** : suivi des projets de travaux étape par étape (projet → collecte des devis → vote → devis retenu → transmis au gestionnaire → planifié → chantier → réception et factures → clôturé), avec journal de chantier et photos.
- **Administration** : validation des annonces, gestion des utilisateurs et des commissions.

```
src/       Frontend React 18 + Vite + React Router + axios
api/       API REST en PHP 8 (sans framework) + MySQL, authentification JWT
public/    Fichiers copiés tels quels dans dist/ (favicon, manifeste, livret d'accueil)
```

## Développement

```bash
cp api/config.example.php api/config.php     # puis le remplir (base, JWT_SECRET, SMTP, FRONTEND_URL)
cd api && ./run_php.sh                       # API sur http://localhost:8080
npm install
npm run dev                                  # http://localhost:5173, /api relayé vers le port 8080
```

## Production

```bash
npm run build      # → dist/
./update.sh        # connexion VPN, rsync de api/ et dist/ vers la Raspberry Pi, droits, redémarrage de php-fpm
```

`update.sh` n'envoie jamais `config.php`, qui doit exister sur le serveur. Côté serveur (Apache + PHP 8.2-FPM), `api/.htaccess` fait le routage : toutes les requêtes `/api/*` vont à `index.php`, et `config.php`, `helpers/` et `routes/` ne sont pas accessibles directement.

### Base de données

Les migrations se trouvent dans `api/migrations/` et s'exécutent une seule fois (par exemple dans phpMyAdmin), **après une sauvegarde**. Le schéma initial n'est pas versionné : il serait utile d'en exporter la structure (sans les données) dans `api/migrations/000_schema.sql`.

### Fichiers téléversés

Les devis, factures et photos de chantier sont stockés dans `api/uploads/` (exclu de Git). Ils ne sont jamais servis directement : ils passent par des routes authentifiées de l'API.

## Fichiers non versionnés

- `api/config.php` : identifiants de la base, `JWT_SECRET`, SMTP ;
- `api/uploads/*` : documents des résidents ;
- `node_modules/`, `dist/`.

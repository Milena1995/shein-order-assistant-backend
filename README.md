# shein-order-assistant-backend

API Node.js / TypeScript de l'assistant de commandes Shein. Elle récupère le contenu des paniers partagés des clientes, calcule les montants dans la devise locale, envoie les récapitulatifs par e-mail et garde l'historique des commandes.

L'interface utilisateur est dans [shein-order-assistant-frontend](https://github.com/Milena1995/shein-order-assistant-frontend).

## Fonctionnement

1. La clé d'accès est vérifiée par un code de sécurité (`/api/auth/validate`).
2. Pour chaque cliente, les paniers Shein partagés sont ouverts avec Playwright (Chromium) et les produits extraits.
3. Les prix sont convertis avec le taux de change fourni, puis la commande est enregistrée en base SQLite.
4. Le récapitulatif peut être envoyé par e-mail (Nodemailer, SMTP).

## Endpoints

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/health`, `/api/health` | État du serveur |
| POST | `/api/auth/validate` | Vérification du code de sécurité |
| POST | `/api/generate` | Extraction des paniers et calcul des commandes (`clients`, `exchange_rate`, `currency`, `orderDate`) |
| POST | `/api/send` | Envoi du récapitulatif par e-mail |
| GET | `/api/history`, `/api/history-with-links` | Historique des commandes |
| GET / DELETE | `/api/history/:id` | Détail ou suppression d'une commande |
| GET / POST | `/api/clients` | Liste ou création de clientes |
| GET | `/api/clients/search` | Recherche de clientes |
| PATCH | `/api/orders/:orderId/payment-status` | Mise à jour du statut de paiement |

Le détail des requêtes et réponses est dans [API_DOCUMENTATION.md](API_DOCUMENTATION.md), et la configuration e-mail dans [EMAIL_SETUP.md](EMAIL_SETUP.md).

## Base de données

SQLite (`orders.db`), créée automatiquement au démarrage : tables `clients`, `cart_links`, `orders`, `order_products`, `order_cart_links`.

## Installation

Node.js 20 ou plus récent.

```bash
npm install          # installe aussi Chromium pour Playwright
npm run dev          # serveur de développement sur http://localhost:3001
npm test             # tests de l'analyse des liens et des prix
```

## Liens de panier acceptés

- Lien de partage de l'appli (`api-shein.shein.com/h5/sharejump/...`) ou lien direct `m.shein.com/cart/share/...`.
- Le message complet copié depuis l'appli (« J'ai trouvé ces articles sur SHEIN… https://… ») : seul le lien est gardé.
- Un lien expiré renvoie vers l'accueil de Shein : l'API répond alors « Ce lien ne mène pas à un panier : il a probablement expiré ». Il faut demander un nouveau lien à la cliente.

Production : `npm run build` puis `npm start`. Le projet est prévu pour un déploiement sur Render (`render-build.sh`).

## Variables d'environnement

| Variable | Rôle |
|---|---|
| `PORT` | Port du serveur (3001 par défaut) |
| `NODE_ENV` | `development` ou `production` |
| `FRONTEND_URL` | Origine autorisée par CORS |
| `API_BASE_URL` | URL publique de l'API |
| `SECURITY_CODE` | Code d'accès à l'application |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Serveur d'envoi des e-mails |
| `PLAYWRIGHT_BROWSERS_PATH` | Emplacement de Chromium (utile sur Render) |

## Pistes d'amélioration

- `orders.db` reste en local : il est ignoré par Git car il contient des données de clientes.
- Tester l'extraction sur un vrai panier partagé récent à chaque fois que Shein change sa page (sélecteurs `.bsc-cart-item…`).

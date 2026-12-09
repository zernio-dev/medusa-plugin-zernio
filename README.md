<p align="center">
  <a href="https://zernio.com">
    <img src="https://zernio.com/apple-icon.png" alt="Zernio" width="60">
  </a>
</p>

<h1 align="center">Zernio for Medusa</h1>

<p align="center">
  Share products to Instagram, TikTok, X, Facebook, LinkedIn, Pinterest, YouTube, Threads, Bluesky and more, straight from the Medusa admin.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@zernio/medusa-plugin"><img src="https://img.shields.io/npm/v/@zernio/medusa-plugin.svg" alt="npm version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/medusa-v2-7c3aed.svg" alt="Medusa v2">
</p>

![Share to social widget on the Medusa product page](https://raw.githubusercontent.com/zernio-dev/medusa-plugin-zernio/main/docs/images/widget.png)

The official [Zernio](https://zernio.com) plugin for [Medusa v2](https://medusajs.com). Every product gets a **Share to social** button that turns it into a post with its title, price, image and a UTM-tagged link. You can publish the post right away, schedule it, or save it as a draft. The plugin can also post automatically when you add a product, drop a price or restock something.

## Features

- **Share to social composer** on the product page. Pick accounts, start from a template, edit the caption with live per-network character counts, choose images, then **publish now**, **schedule** or **save a draft**.
- **Templates** with `{{title}}`, `{{price}}`, `{{old_price}}`, `{{url}}`, `{{description}}`, `{{handle}}` and `{{collection}}`.
- **Auto-posts** (all opt-in):
  - **New product**: when a product is created as published, or a draft is published for the first time.
  - **Price drop**: when the lowest base price of a product goes down in any currency. Deduplicated to one post per hour.
  - **Back in stock**: when a sold-out product gets sellable stock again. Deduplicated to one post per day.
- **UTM tagging** of storefront links (`utm_source=zernio`, `utm_medium=social`, `utm_campaign=<trigger>`, `utm_content=<handle>`). Values you set yourself are never overwritten.
- **Post history** with live status from Zernio: on each product, and across the store on a **Social** page. You can cancel scheduled posts and delete drafts.
- **Safe by default**: auto-posts go only to the accounts you pick in a template, they are saved as drafts unless you choose otherwise, and a `draftOnly` switch forces every post to be a draft (handy for staging).
- Works with Medusa's local file storage: images that aren't publicly reachable are uploaded to Zernio first.

| Composer | Settings |
|---|---|
| ![Composer](https://raw.githubusercontent.com/zernio-dev/medusa-plugin-zernio/main/docs/images/composer.png) | ![Settings](https://raw.githubusercontent.com/zernio-dev/medusa-plugin-zernio/main/docs/images/settings.png) |
| **Templates** | **Social post history** |
| ![Template editor](https://raw.githubusercontent.com/zernio-dev/medusa-plugin-zernio/main/docs/images/template.png) | ![Post history](https://raw.githubusercontent.com/zernio-dev/medusa-plugin-zernio/main/docs/images/history.png) |

## Requirements

- Medusa `>= 2.23`
- A Zernio account with at least one connected social account, and an API key from [zernio.com](https://zernio.com) (Dashboard → API Keys)

## Installation

```bash
npm install @zernio/medusa-plugin
# or: yarn add @zernio/medusa-plugin / pnpm add @zernio/medusa-plugin
```

Add your API key to the Medusa backend's `.env`:

```bash
ZERNIO_API_KEY=sk_...
```

Register the plugin in `medusa-config.ts`:

```ts
module.exports = defineConfig({
  // ...
  plugins: [
    {
      resolve: "@zernio/medusa-plugin",
      options: {
        apiKey: process.env.ZERNIO_API_KEY,
        storefrontUrl: "https://shop.example.com/products/{{handle}}",
        timezone: "Europe/Madrid",
      },
    },
  ],
})
```

Run the migrations, then start Medusa:

```bash
npx medusa db:migrate
npm run dev
```

Open **Settings → Zernio** in the admin to check the connection, and open any product to find the **Share to social** card.

## Configuration

### Plugin options

| Option | Type | Default | Description |
|---|---|---|---|
| `apiKey` | `string` | `process.env.ZERNIO_API_KEY` | Zernio API key. Keep it in the environment, never in code. |
| `storefrontUrl` | `string` | none | Product URL pattern for `{{url}}`. Supports `{{handle}}` and `{{id}}`. |
| `timezone` | `string` | `"UTC"` | IANA timezone for "publish at time of day" templates. |
| `defaultProfileId` | `string` | none | Zernio profile whose accounts are suggested first. |
| `defaultAccountIds` | `string[]` | `[]` | Accounts preselected in the composer. |
| `draftOnly` | `boolean` | `false` | Save every post as a Zernio draft, whatever the composer or template says. |
| `mediaHosts` | `string[]` | none | Optional allowlist (`host[:port]`) of hosts the server may download non-public product images from, e.g. `["localhost:9000"]`. |
| `baseUrl` | `string` | SDK default | Override the Zernio API URL (testing only). |

`storefrontUrl`, `timezone`, default profile and accounts, UTM tagging and the auto-post toggles can also be changed in **Settings → Zernio**. Values saved there win over the options.

### Templates

Templates are captions with variables. They live in **Settings → Zernio → Templates**. A template is either:

- a **composer preset** (`manual`): pick it in the Share to social composer, and its accounts are preselected; or
- an **auto-post template** (`new_product`, `price_drop`, `back_in_stock`): used by that trigger. It must name at least one account and sets how posts go out (draft, scheduled or published).

| Variable | Value |
|---|---|
| `{{title}}` | Product title |
| `{{price}}` | Lowest base price, formatted in the store's default currency (`€39.00`) |
| `{{old_price}}` | Previous price (price-drop posts only, otherwise empty) |
| `{{url}}` | Storefront URL from `storefrontUrl`, UTM-tagged when UTM tagging is on |
| `{{description}}` | Plain-text description, first 200 characters |
| `{{handle}}` | Product handle |
| `{{collection}}` | Collection title |

Unknown variables are left as they are, so a typo shows up in the preview instead of disappearing. Without a template, the composer starts from a sensible default caption.

### Draft-only mode

Set `draftOnly: true` (for example from an env var) to save every post as a Zernio draft, whether it comes from the composer or an auto-post template. "Publish now" and "Schedule" are disabled in the composer, and a banner explains why. Use it on staging stores, or while you set up templates on a live store, then review and publish the drafts in Zernio.

```ts
options: {
  apiKey: process.env.ZERNIO_API_KEY,
  draftOnly: process.env.ZERNIO_DRAFT_ONLY === "true",
}
```

### Auto-posting

1. In **Settings → Zernio → Templates**, create a template for the trigger (for example *Auto-post: New product*), pick the accounts, and choose whether posts are **saved as drafts**, **scheduled** (a delay in minutes or a time of day) or **published immediately**.
2. Turn the trigger on under **Auto-posting**.

An auto-post is only created when the trigger is on **and** an active template for it names at least one account. Products that aren't published are skipped. Price drop and back-in-stock compare against the last state the plugin saw, so the first change after you install only records a baseline.

| Trigger | Medusa events |
|---|---|
| New product | `product.created`, and `product.updated` when the status changes to `published` |
| Price drop | `product.updated`, `product-variant.updated` (emitted by variant price edits) |
| Back in stock | `inventory-level.created`, `inventory-level.updated` |

Price drop looks at base prices (no price list, no quantity tiers). Sale prices from price lists aren't treated as drops yet.

## How it works

- A `zernio` module stores templates, settings, a post log and a per-product snapshot (lowest price per currency, sellable stock, status).
- `createSocialPostWorkflow` (exported from `@zernio/medusa-plugin/workflows`) renders the caption, resolves accounts and media, creates the post through the official [`@zernio/node`](https://www.npmjs.com/package/@zernio/node) SDK, and logs it. If a later step fails, the Zernio post is deleted.
- Posts carry `externalId: "medusa:<product_id>"` and `metadata.source = "medusa"`, so you can find them through the Zernio API too.

You can use the workflow from your own code, for example a scheduled job:

```ts
import { createSocialPostWorkflow } from "@zernio/medusa-plugin/workflows"

await createSocialPostWorkflow(container).run({
  input: {
    product_id: "prod_123",
    trigger_type: "manual",
    account_ids: ["<zernio account id>"],
    mode: "schedule",
    scheduled_for: "2027-01-15T10:00:00Z",
  },
})
```

### Admin API

All routes are under `/admin/zernio` and need an authenticated admin user.

| Method | Route | Purpose |
|---|---|---|
| GET | `/admin/zernio/status` | Connection, plan, profiles, accounts, settings |
| GET/POST | `/admin/zernio/settings` | Read or update settings |
| GET/POST | `/admin/zernio/templates` | List or create templates |
| GET/POST/DELETE | `/admin/zernio/templates/:id` | Read, update or delete a template |
| POST | `/admin/zernio/preview` | Render a template for a product |
| GET | `/admin/zernio/posts?product_id=` | Post history with live Zernio status |
| POST | `/admin/zernio/posts` | Create a post (`mode`: `publish`, `schedule`, `draft`) |
| DELETE | `/admin/zernio/posts/:id` | Cancel a scheduled post or delete a draft |

## Security

- The API key is read on the server only (plugin options or `ZERNIO_API_KEY`). It is never stored in the database, never sent to the admin bundle, and never returned by the admin API, which only reports whether a key is configured.
- Anything that looks like an API key is redacted from errors before they are logged, saved in the post history or shown in the admin.
- Every route sits under `/admin` and requires an authenticated admin user. The plugin adds no store routes.
- Public HTTPS image URLs go to Zernio untouched. The server downloads an image itself only when it is one of the product's own images and isn't publicly reachable (Medusa's local file storage). Those downloads refuse link-local, cloud-metadata and CGNAT addresses (checked after DNS resolution as well), don't follow redirects, accept JPEG, PNG, WebP and GIF only, and stop at 20 MB and 15 seconds. `mediaHosts` restricts them further.

## Local development

```bash
git clone https://github.com/zernio-dev/medusa-plugin-zernio
cd medusa-plugin-zernio
npm install
npm test            # unit tests (templates, UTM, scheduling, trigger detection)
npm run build       # medusa plugin:build

# link into a local Medusa app
npx medusa plugin:publish
cd ../my-medusa-store && npx medusa plugin:add @zernio/medusa-plugin
```

Use `npx medusa plugin:develop` in the plugin folder to rebuild and republish on every change.

## Support

- Docs: [docs.zernio.com](https://docs.zernio.com)
- Issues: [GitHub](https://github.com/zernio-dev/medusa-plugin-zernio/issues)

## License

MIT © Zernio

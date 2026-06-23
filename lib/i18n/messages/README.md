# i18n Messages

Each locale lives in one JSON file under `./locales`.

Keys are grouped by their dot-path namespaces. For example, `dashboard.ops.title`
is stored as:

```json
{
  "dashboard": {
    "ops": {
      "title": "Operations Summary"
    }
  }
}
```

When a key is both a label and a namespace, the direct label is stored in `_`.
For example, `settings.webhooks` and `settings.webhooks.title` are stored as:

```json
{
  "settings": {
    "webhooks": {
      "_": "Webhooks",
      "title": "Webhook endpoints"
    }
  }
}
```

Every locale file should keep the same key surface as `en.json`.

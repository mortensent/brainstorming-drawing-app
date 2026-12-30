# Integration notes

These notes cover how to embed Linkboard in another platform and how to save drafts in a database.

## Document format

New drawings have `schemaKind: "drawing"` and decks have `schemaKind: "deck"`. Both use `schemaVersion: 1`. The shared migration function accepts unversioned documents, validates IDs and drawing nesting, then applies the version before the existing per-app defaults run. Unknown versions are rejected before editing. Keep future migrations in [storage.js](../src/shared/storage.js).

A drawing contains these fields

```jsonc
{
  "schemaKind": "drawing", "schemaVersion": 1,
  "id": "d8k2…",            // stable id, also used as the draft key
  "title": "Sensor Node PCB",
  "desc": "…",
  "updated": 1765800000000,  // ms epoch, set on every change
  "nodes": [{
    "id": "n…", "name": "ESP32-S3 MCU", "shape": "chip", "color": "blue",
    "x": 480, "y": 300, "w": 250, "h": 140,
    "parent": "n…" | null,   // nesting
    "collapsed": false,
    "notes": "…", "props": [["Part", "ESP32-S3-WROOM-1"]],
    "owner": "Sam", "hours": 40, "status": "todo|doing|done|blocked", "due": "2027-02-15", "start": "2027-01-04",
    "part": "mcu-esp32s3",                          // the library part it came from, if any
    "ports": [{ "id": "i2c0", "name": "I2C0", "type": "com-i2c", "dir": "in|out|bidir|passive",
                "volts": "3.0-3.6", "addr": "0x68", "max": 1, "req": true }],
    "accept": ["noport:n…"]                          // warnings accepted on this box
  }],
  "edges": [{
    "id": "e…", "from": "n…", "to": "n…",
    "tag": "t…" | null,        // signal bundle
    "style": "solid|dashed|dotted", "arrow": "none|end|both",
    "label": "400 kHz", "note": "…", "expanded": false,
    "fromPort": "i2c0", "toPort": "i2c", "taps": [{ "node": "n…", "port": "i2c" }],
    "accept": ["canterm"]                            // warnings accepted on this connection
  }],
  "tags": [{
    "id": "t…", "src": "com-i2c",   // built-in palette id it was copied from, or null for custom tags
    "name": "I2C", "cat": "Communications", "color": "blue",
    "style": "solid", "arrow": "both",
    "signals": [{ "name": "SCL", "detail": "Clock (open-drain)" }, { "name": "SDA", "detail": "Data (open-drain)" }],
    "note": ""
  }]
}
```

Every tag a diagram uses lives inside the diagram, so each document is self-contained.

## Storage adapter

The app only reaches storage through a small async interface (`list`, `load`, `save`, `remove`). It currently uses `localStorage`. To switch to a server, define a config object **before** the app script runs:

```html
<script>window.LINKBOARD_CONFIG = { storage: 'rest', apiBase: '/api' };</script>
```

The REST adapter expects these endpoints:

| Method | Path | Body / response |
| --- | --- | --- |
| `GET` | `/api/drafts` | → `[{ id, title, updated }]` |
| `GET` | `/api/drafts/:id` | → document JSON |
| `PUT` | `/api/drafts/:id` | document JSON → any JSON or 204 |
| `DELETE` | `/api/drafts/:id` | → 204 |

### Suggested Postgres schema

```sql
create table linkboard_drafts (
  id          text primary key,
  owner_id    uuid not null,
  title       text not null,
  doc         jsonb not null,
  updated_at  timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index on linkboard_drafts (owner_id, updated_at desc);
-- Optional: search inside diagrams, e.g. every draft that uses an I2C tag
create index on linkboard_drafts using gin ((doc -> 'tags'));
```

`PUT` is an upsert: `insert … on conflict (id) do update set doc = excluded.doc, title = excluded.title, updated_at = now()`.

## Documents on the server

`serve.py` keeps whole documents from all six apps in the same database as `/api`, for saving from one device and opening on another. `src/shared/places.js` uses it, in the browser and in the Windows app. `kind` is `drawing`, `deck`, `floorplan`, `plotline`, `partlist` or `guide`.

| Method | Path | Body / response |
| --- | --- | --- |
| `GET` | `/api/files` | → `{ files: [{ kind, id, title, updated, rev, size, by, mark }] }`, newest first |
| `GET` | `/api/files/:kind/:id` | → the document with its attachments inside, and its version in `X-Rev`. `?meta=1` gives only its line |
| `PUT` | `/api/files/:kind/:id` | the document. `If-Match` is the version it was made from, `0` for a new one → its line, or 409 with the line of the version that is there (`{ rev: 0 }` if none) |
| `DELETE` | `/api/files/:kind/:id` | → 204 |

`X-Mark` is a fingerprint worked out by the app and `X-Device` the name shown to others. There is no log-in: keep the server on a private network.

## Embedding with `postMessage`

When the app runs inside an iframe, it sends this message to the parent page on every change:

```js
{ source: 'linkboard', type: 'change', doc }
```

Linkboard accepts messages only from its direct parent. Both directions use the app's own origin by default. For a trusted cross-origin host, set `window.LINKBOARD_CONFIG.hostOrigin` in the app before startup to the exact parent origin including scheme and port. Opaque origins are rejected. On the host, check both `event.source === iframe.contentWindow` and `event.origin === appOrigin` before handling a reply.

```js
const appOrigin = new URL(iframe.src).origin;
iframe.contentWindow.postMessage({ source: 'linkboard-host', type: 'load', doc }, appOrigin);
iframe.contentWindow.postMessage({ source: 'linkboard-host', type: 'get', requestId: 1 }, appOrigin);
// replies with { source: 'linkboard', type: 'doc', doc, requestId: 1 }
```

Add `?mode=view` to the URL for the read-only viewer.

A host page in the same window can use `window.Linkboard` directly: `Linkboard.doc`, `Linkboard.load(doc)`, `Linkboard.exportHTML('view' | 'edit')`.

## Standalone exports

Exported HTML files are the full app with the diagram embedded in `<script id="embedded-doc" data-mode="view|edit">`. When an editable export is opened, the app keeps any newer local edits of the same diagram id and offers a button to revert to the file's version.

## Parts library storage

Parts are kept in the browser under `linkboard.parts` as a JSON array of
`{ id, cat, name, shape, color, w, h, props, notes, ports }`. A shared library would replace that with:

| Method | Path | Body / response |
|---|---|---|
| `GET` | `/api/parts` | → `[part]` |
| `PUT` | `/api/parts/:id` | part → 204 |
| `DELETE` | `/api/parts/:id` | → 204 |

Port `type` values are tag type keys. Built-in ones are the palette ids (`com-i2c`, `pwr-5v`…); custom ones are `custom:<tag name>`. A shared library with the design suite would map the module tool's pin `function` families onto these keys.

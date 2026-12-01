# CohhVOD

A tiny native macOS app that wraps [vodchat.cohhilition.com](https://vodchat.cohhilition.com/) in its own window, with a theater layout: full-height video on the left, chat on the right, and an optional playlist strip under the chat.

Unofficial fan project, not affiliated with the site or its creators.

## Build

Needs only the Xcode Command Line Tools (`xcode-select --install`), macOS 12+.

```bash
./build.sh
open CohhVOD.app
```

Drag `CohhVOD.app` to `/Applications` to keep it. Custom CSS can be dropped in `~/Library/Application Support/CohhVOD/custom.css`.

## License

MIT, see [LICENSE](LICENSE).

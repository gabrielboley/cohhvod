# CohhVOD

A tiny native macOS app that wraps [vodchat.cohhilition.com](https://vodchat.cohhilition.com/) in its own window, with a theater layout: full-height video on the left, chat on the right, and an optional playlist strip under the chat.

Unofficial fan project, not affiliated with the site or its creators.

## Download

**[⬇ Download CohhVOD.zip](https://github.com/gabrielboley/cohhvod/releases/latest/download/CohhVOD.zip)** (macOS 12+, Apple Silicon and Intel)

Unzip it and drag `CohhVOD.app` to your Applications folder.

The app isn't notarized by Apple, so macOS blocks it the first time you open it:

- **macOS 14 and earlier:** right-click the app, choose **Open**, then click **Open** again.
- **macOS 15 and later:** try to open it once, then go to **System Settings → Privacy & Security**, scroll down, and click **Open Anyway**.

You only need to do this once. If you'd rather not trust a prebuilt binary, build it yourself (below).

## Build from source

Needs only the Xcode Command Line Tools (`xcode-select --install`), macOS 12+.

```bash
./build.sh
open CohhVOD.app
```

Drag `CohhVOD.app` to `/Applications` to keep it. Custom CSS can be dropped in `~/Library/Application Support/CohhVOD/custom.css`.

## License

MIT, see [LICENSE](LICENSE).

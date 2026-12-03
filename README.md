# CohhVOD

A tiny native macOS app that wraps [vodchat.cohhilition.com](https://vodchat.cohhilition.com/) in its own window, with a theater layout: full-height video on the left, chat on the right, and an optional playlist strip under the chat.

Unofficial fan project, not affiliated with the site or its creators.

## Features

- **Theater layout:** full-height video with chat beside it, and a playlist strip under the chat that shows how long the playlist is.
- **Continue watching:** the home page picks up where you left off in each game. A **Games** menu in the player jumps between the games you're watching, with the full catalog at the end.
- **Watch live:** while CohhCarnage is live, a **Live** tab appears next to Games, and a banner shows on the home page. The stream plays from YouTube when he's live there, for the sharper picture, and from Twitch otherwise. You can switch between them above the chat.
- **Twitch and YouTube chat together:** live chat looks like VodChat's replay chat, with a Twitch or YouTube mark on each line. Twitch chat is held back a few seconds so it lines up with the YouTube video. YouTube chat can be turned off.
- **Remembers your Twitch login:** the login you use on VodChat is saved in your Keychain and filled in next time.

YouTube chat is read from YouTube's own chat page, so a change on YouTube's side can stop it until the app is updated. The video and Twitch chat keep working.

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

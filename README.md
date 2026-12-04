# App desk

A small macOS app that keeps the web pages and commands you use often in one grid, so each is one click away.
The UI is available in English and Korean (앱데스크).

Requires macOS 13 or later.

## Get a build

Every push to `main` is built by GitHub Actions on Apple silicon. Open the latest successful
**Build** run, download the `App-desk-macos-arm64` artifact, and unzip it (the artifact holds a second zip
that preserves the app's permissions).

The build is not signed or notarized, so macOS quarantines it. If you trust the build, remove the flag:

```bash
xattr -dr com.apple.quarantine "App desk.app"
```

## Develop

Needed: Xcode Command Line Tools, [rustup](https://rustup.rs), and Node 24.

| Tool | Version | Pinned in |
|---|---|---|
| Rust | 1.90.0 | `rust-toolchain.toml` (rustup installs it automatically) |
| Node | 24.7.0 | `.node-version`, `volta` in `package.json` |
| pnpm | 12.25.1 | `packageManager`, `volta` in `package.json` |

Volta users get pnpm pinning only with `VOLTA_FEATURE_PNPM=1`; otherwise run `volta install pnpm@12.25.1`.

Clone and install:

```bash
git clone https://github.com/app-desk/app-desk.git
```

```bash
pnpm -C app-desk install
```

Run in development mode:

```bash
pnpm -C app-desk tauri dev
```

Build a debug bundle (the Rust build cache takes several GB):

```bash
pnpm -C app-desk tauri build --debug --bundles app
```

The bundle is written to `src-tauri/target/debug/bundle/macos/App desk.app`.

Packages published less than a day ago are refused (`minimumReleaseAge` in `pnpm-workspace.yaml`).

## License

[GNU AGPL v3.0](LICENSE)

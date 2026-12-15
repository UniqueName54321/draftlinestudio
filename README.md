# Draftline

Draftline is a writing environment for novelists. The desktop app combines a focused rich-text editor with offline spelling and grammar checks, character and relationship indexing, story-planning tools, and optional AI-assisted editing.

This fork is a *very* early independetly developed project, ran by UniqueName54321 and coded by Codex. As such, you shouldn't expect it to be as stable as upstream.

Draftline runs on Windows, macOS, and Linux. [Android and iOS](#mobile) builds are experimental. **iOS is untested.**

**1.0 is here.** Draftline is stable and ready for real work: the format is settled, and it has been used daily on book-length manuscripts throughout development. That is not a claim of being bug-free, and anything you hit is worth telling us about — Help → Report an Issue in the app opens a report with your version already filled in, or open one in the [issue tracker](https://github.com/DraftlineStudio/draftlinestudio/issues) directly.

[Official website](https://draftline.ink) · [Changelog](CHANGELOG.md) · [Documentation](docs/README.md)

## Features

- Rich chapter-based manuscript editing powered by TipTap and ProseMirror
- Fast offline spelling and grammar diagnostics
- Character detection, entity resolution, aliases, appearances, and relationship analysis
- Private local chapter structure, pacing, readability, dialogue, keyword, and extractive-summary analysis
- Story bible, timelines, beat sheets, foreshadowing, and knowledge tracking
- Chapter-scoped find and replace
- Local evidence-backed Ask Draftline explorer with manuscript-generated starting points, natural questions, confirmed-character aliases, chapter and character-knowledge trails, missing-name and singleton signals, exact excerpts, and source navigation
- Automatic source-backed Story Timeline with chapter density, event/character/place/time filters, explicit uncertainty, and direct manuscript navigation
- Source-backed Continuity review for identity gaps, one-off characters, knowledge ordering, conflicting physical facts, suspicious clock movement, and thin plot coverage
- Persistent local fact/event evidence indexing with exact source sentences, durable author review decisions, a ranked review queue, and an inspectable Evidence Archive
- Optional activity-based local saves, embedded chapter version history with side-by-side restore, and rolling manuscript backups
- EPUB and DOCX import, and a guided export wizard for EPUB, DOCX, reading-copy PDF, print-ready and hardcover interiors, and audiobook narration scripts
- Optional AI line editing, copy editing, rewriting, and inline assistance
- Bundled plugins with capability/resource metadata and a marketplace foundation for optional local analysis packs

## Privacy and AI

Draftline stores manuscripts locally in `.draftline` project files. Spelling, grammar, character indexing, relationships, and bundled story/pacing analysis run locally.

AI features are optional and disabled until configured. When an AI feature is used, the selected manuscript text and its editing instructions are sent to the provider or command-line tool selected in Settings. Supported paths include local endpoints, provider APIs, Claude Code, and OpenAI Codex. Those services have their own privacy and data-retention policies.

Draftline installs and runs tested, version-pinned Claude Code and Codex CLI releases from its local application-data directory. AI editing requests run in disposable workspaces with model-facing shell, filesystem, browser, application, and sub-agent tools disabled. Global CLI installations on `PATH` are not used by Draftline.

AI debug logging is opt-in because its logs can contain prompts and manuscript text. Draftline also creates local rolling backups containing the complete manuscript.

## Technology

- Go backend using [Wails v2](https://wails.io/) on desktop
- [Capacitor](https://capacitorjs.com/) 8 on Android and iOS
- React 19 and TypeScript frontend
- TipTap/ProseMirror editor
- Zustand state management
- prose/v3 local natural-language processing
- Vitest and Go test suites

## Downloads

Prebuilt packages are attached to each [GitHub release](https://github.com/DraftlineStudio/draftlinestudio/releases): a Windows installer and portable exe, a universal macOS disk image, and Linux packages: a `.deb` for Debian, Ubuntu, and their derivatives, an `.rpm` for Fedora, RHEL, Rocky, and openSUSE, and an AppImage for other distributions (the AppImage does not start on Ubuntu 22.04; use the `.deb` there). See [docs/RELEASING.md](docs/RELEASING.md) for platform requirements and signing status.

## Mobile

**iOS is untested.** The Android and iOS apps share the desktop editor's rich-text formatting, typography, and chapter find/replace. Tap **Chapters** to switch sections, add chapters, or edit book details. On wider tablets, the chapter list stays beside the page. Swipe the formatting bar to see more tools.

- **New Book** starts a manuscript on this device. **Import Book** opens a separate copy of a `.draftline` file (up to 64 MiB, 96 MiB expanded). The original file is not changed.
- Edits autosave in the app's offline library. **Export** shares a `.draftline` copy you can save to Files or open on desktop. There is no automatic sync. Export before uninstalling or clearing app data, and keep a separate backup.
- Desktop tools such as story analysis, planning, AI, chapter history review, and publishing exports are not available on mobile. Imported artwork, history, and planning files travel with the exported project.

GitHub Actions builds an **unsigned Android APK** and an **unsigned iOS device app (.app.zip)** on release or manual **Release** runs. These are build artifacts, not ready-to-install store packages. Sign the APK before installing it and keep the same signing key for updates. For iOS, build and sign in Xcode.

## Building from source

### Requirements

- Go 1.25 or newer
- Node.js with npm
- Wails CLI 2.15.0
- The platform dependencies listed in the [Wails installation guide](https://wails.io/docs/gettingstarted/installation/)

Install the matching Wails CLI if needed:

```powershell
go install github.com/wailsapp/wails/v2/cmd/wails@v2.15.0
```

Run Draftline in development mode:

```powershell
cd wails
wails dev
```

Build a desktop executable:

```powershell
cd wails
wails build
```

### Android and iOS builds

Use Node.js 22.12+ and JDK 21 on `PATH` for both targets. The mobile app does not require Wails or a running desktop server. From `wails/frontend`, run `npm ci` once, then choose a target:

**Android** (Android Studio with SDK 36, Android 7.0+ with an up-to-date WebView):

```sh
npm run mobile:prepare -- android
npx cap open android
```

Run on a device or emulator in Android Studio. For an unsigned build, run `./gradlew :app:assembleRelease` from `android/` (`gradlew.bat` on Windows). The APK is under `app/build/outputs/apk/release/`.

**iOS — untested** (macOS, Xcode 26+, iOS 15+):

```sh
npm run mobile:prepare -- ios
npx cap open ios
```

Select your development team in Xcode under Signing & Capabilities, choose a device or simulator, and run the App scheme.

Re-run `mobile:prepare` for the target after web changes. It builds the frontend and creates or syncs the local native project. For a browser preview, run `npm run dev:mobile`; Export downloads a file instead of opening a native share sheet.

## Testing

From `wails`:

```powershell
go test ./...
go vet ./...
```

From `wails/frontend`:

```powershell
npm test
npx tsc --noEmit
npm run build
```

## Repository layout

```text
Draftline/
├── docs/                  Architecture, data-model, feature, and roadmap documentation
├── wails/                 Desktop application and Go backend
│   ├── frontend/          Shared React UI, mobile library, and Capacitor build tools
│   └── internal/          Book, backup, indexing, export, and support packages
├── CHANGELOG.md           Linear build-version history
├── ROADMAP.md             Current product roadmap and refactoring plans
└── LICENSE                MIT License
```

## The `.draftline` format

A `.draftline` project is a ZIP-based archive containing a manifest, chapter HTML, book metadata, embedded chapter history, and optional analysis and story-planning data. See the [data-model documentation](docs/data-model/DATA-MODEL.md) and [book backend documentation](docs/backend/book/BOOK.md) for details.

Draftline reads and writes its own archives, keeps embedded chapter history inside them, and maintains rolling local backups alongside your projects.

## Versioning

Draftline uses linear build versioning in the form `MAJOR.MINOR.BUILD`. The build component increases for each change on the main branch; major and minor components identify manually selected milestones. It does not claim Semantic Versioning compatibility.

See [docs/VERSION.md](docs/VERSION.md) for the version-maintenance process.

## License

Draftline is available under the [MIT License](LICENSE).

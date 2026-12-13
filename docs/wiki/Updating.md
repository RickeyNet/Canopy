# Updating

Open Help with **?** or F1 and choose **Updates**. It shows your version.

1. Press **Check for updates**.
2. If a new version is available, read its notes.
3. Press **Download and install**. Skilltree downloads it, installs it and opens the new version. Your data stays.

Nothing is installed unless you press that button. Each download's signature is checked first.

**Check on startup** (on by default) looks for a new version when you open the app, at most once a day, and only shows a banner.

**Release notes** in Help lists what changed in the latest versions. Offline, it shows the notes that came with your copy.

## Installing by hand

Download the installer from the [releases page](https://github.com/RickeyNet/skilltree/releases). The installers are not code signed yet:

- **Windows**: at "Windows protected your PC", choose **More info**, then **Run anyway**.
- **macOS**: drag the app to Applications, then run `xattr -cr /Applications/Skilltree.app` in Terminal.
- **Linux**: make the AppImage executable before running it.

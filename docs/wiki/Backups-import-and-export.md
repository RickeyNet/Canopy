# Backups, import and export

## Where your data is

Skilltree saves automatically to `data.json` in its data folder:

| System | Folder |
| --- | --- |
| Windows | `%APPDATA%\com.skilltree.app` |
| macOS | `~/Library/Application Support/com.skilltree.app` |
| Linux | `~/.local/share/com.skilltree.app` |

## Daily backups

The `backups` folder inside it keeps one copy for each of the last 7 days you used the app, as it was at the first save of that day.

To go back to one, use **Settings > Your data > Import data** and choose the backup file.

If `data.json` can't be read, Skilltree keeps it aside as `data.corrupt-<time>.json` and loads the newest good backup.

## Export and import

**Export data** writes everything to a file you choose. Use it to move to another computer.

**Import data** replaces all your current data with the file's. Skilltree asks first and saves a copy of what you have to the backups folder.

API keys are not in the data or exports. Enter them again on a new computer.

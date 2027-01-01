<!-- Written by tools/pages.mjs. Change the release or apps.json, not this file. -->

[All apps](../README.md)

<img src="../.github/assets/icons/windownote.png" width="72" height="72" alt="">

# WindowNote

Pin a note to an app window. It reappears when you return to that window.

**[Download 0.9.4 for macOS](https://www.balane.app/download/windownote)** · **[Download 0.9.4 for Windows](https://www.balane.app/download/windownote-win)**

The Mac version needs macOS 12 or later.

[About WindowNote](https://www.balane.app/en/apps/windownote) · [Known bugs](https://www.balane.app/en/status) · [Support](https://www.balane.app/en/support?app=windownote)

## Versions

### 0.9.4

Sep 7, 2026 · [Files and German text](https://github.com/JHBalane/Balane-Releases/releases/tag/windownote-v0.9.4)

**Windows**

- WindowNote has its own icon in the taskbar, the notification area and the list of installed apps.
- Closing the window no longer quits the app. The icon in the notification area now appears at start.
- The menu of that icon always works. Settings and Quit are always there.

**Known problem on Windows**

- On at least one computer, WindowNote finds no windows and no tabs. We do not know the cause yet, and this version does not fix it. If you see this, open Settings, choose Copy diagnostics and send us the text.

**macOS**

- No changes since 0.9.3.

### 0.9.3

Sep 7, 2026 · [Files and German text](https://github.com/JHBalane/Balane-Releases/releases/tag/windownote-v0.9.3)

**macOS**

- WindowNote recognises windows in a new, more reliable way. A note stays even if one check misses its window.
- The app no longer freezes at start. The first check takes about 0.1 seconds. Before, it took 2.9.
- Notes no longer flicker.
- WindowNote uses almost no processor time when nothing happens: at most 0.4 percent instead of 12.8.
- Notes know which desktop they belong to. This helps when two windows have the same name.

**Windows**

- No changes to the app. There is now a package for the Microsoft Store.

### 0.9.2

Aug 17, 2026 · [Files and German text](https://github.com/JHBalane/Balane-Releases/releases/tag/windownote-v0.9.2)

- A note stays with its window, even if two terminal windows have the same name.
- A note no longer comes loose when a terminal prints a lot of text.
- If WindowNote cannot tell two windows apart, it now says "probably" and no longer claims to be certain.

**macOS**

- Notes no longer cover WindowNote's own window.
- Notes hide faster behind other windows, and at once when you switch apps.

**Windows**

- Notes hide behind windows that lie in front of theirs. Before, they were always on top.

### 0.9.1

Jul 22, 2026 · [Files and German text](https://github.com/JHBalane/Balane-Releases/releases/tag/windownote-v0.9.1)

**macOS**

- A note on a browser tab stays when you follow a link, even after a restart.
- Pause in the menu now really stops the notes.
- Settings has a new button, Copy diagnostics. It lists the windows and tabs that WindowNote can see. The text leaves your computer only if you send it.

**Windows**

- Notes appear. Before, they were saved but never shown.
- WindowNote has an icon with a menu in the notification area. Closing the window keeps the app running there.
- WindowNote can start with Windows.

### 0.9.0

Jul 22, 2026 · [Files and German text](https://github.com/JHBalane/Balane-Releases/releases/tag/windownote-v0.9.0)

- First public version.
- Pin notes to app windows. They are still there after a restart.

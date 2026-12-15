# Canopy

Canopy is a desktop app that turns studying for IT certifications, coding courses and a college degree into a game.
Log your study time, earn XP, keep a streak, and see what to study next.

It runs on Windows, macOS and Linux. Your data stays on your computer, and there is no account.

![The Today screen: level, streak, daily quests and a CCNA card with days to the exam and a readiness estimate](docs/images/today.png)

## What it does

### Shows you what to study next

**Today** has a card for everything you're studying, three daily quests, and the topics most worth your time. Each cert
gets an [exam readiness](docs/wiki/Exam-readiness.md) estimate, worked out from your topic ratings, quiz results and
practice exams, along with the three topics holding it back.

### Maps your certs and courses

The skill tree shows what you've earned, what you're studying and what could come next.

- **Certs:** more than 90 exam blueprints from CompTIA, Cisco, AWS, Microsoft, Palo Alto Networks, HPE Aruba Networking
  and Hack The Box. Canopy also tracks when the certs you hold expire.
- **Courses:** boot.dev, freeCodeCamp, Mimo and CBT Nuggets, or your own from a pasted chapter list.
- **Degrees:** WGU's School of Technology programs, or a custom degree from any school.

![The skill tree: CompTIA Network+ earned, suggested next certs, and Cisco CCNA in progress](docs/images/skill-tree.png)

### Tests you like the real exam

Take a practice test on one topic or across your weakest ones. Flag questions, jump around with the question map, then
review why each wrong answer is wrong. You can leave a test and resume it later.

Practice tests are written by the optional [AI coach](docs/wiki/AI-coach-setup.md), which needs your own Anthropic,
OpenAI or xAI key, or a Claude subscription through Claude Code. Everything else works without it.

![A practice test question with four choices, a question map and the focus timer running](docs/images/practice-test.png)

### Times your focus

Work in rounds with breaks between them, with optional exercise and water prompts. A finished study round is logged for
you and earns XP. You can also time work tasks, or run the timer during a practice test.

![The Focus screen with a study round running](docs/images/focus.png)

### Keeps your history

See a year of study at a glance, look back at every session, and review your recent practice tests.

![The History screen: an activity calendar, study streaks and past sessions](docs/images/history.png)

### And the rest of your day

The **Work** tab holds project tasks, step-by-step procedures and personal to-dos. There are also trophies, achievements
and nine color themes.

*The screenshots use made-up data.*

## Install

Download the installer for your computer from the [Releases page](https://github.com/RickeyNet/Canopy/releases):

| Your computer | File to download |
| --- | --- |
| Windows | `windows-x64-installer.exe` |
| Mac with Apple silicon (M1 or newer) | `macos-arm64-installer.dmg` |
| Mac with an Intel processor | `macos-x64-installer.dmg` |
| Linux | `linux-x64-installer.AppImage`, `.deb` or `.rpm` |

The installers aren't code signed yet, so your system may warn you the first time:

- **Windows:** if you see "Windows protected your PC", choose **More info**, then **Run anyway**.
- **Mac:** if it says Canopy is damaged or can't be verified, drag it to Applications, run
  `xattr -cr /Applications/Canopy.app` in Terminal, then open it again.
- **Linux:** make the AppImage executable (`chmod +x`) before running it.

Canopy can check for new versions and install them when you say so.

## Your data and privacy

Your progress is saved in a file on your computer, with daily backups, and you can export it at any time. API keys are
kept in your system's keychain (on Linux, only until the computer restarts). Your study progress leaves your computer only when you use the AI coach, which sends it
to the provider you chose. Session notes are sent only if you turn that on.

## Learn more

- [Getting started](docs/wiki/Getting-started.md)
- [All help pages](docs/wiki/Home.md), also in the app under **Help** (F1)
- [What's new](CHANGELOG.md)
- [Building and developing Canopy](DEVELOPMENT.md)

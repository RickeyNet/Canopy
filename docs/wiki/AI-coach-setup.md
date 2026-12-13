# AI coach setup

The coach is optional. Everything else works without it. It can plan your day, quiz you, and go over a practice exam logged in the last 3 days. It appears on **Today**.

## Choose a provider

In **Settings > AI coach**, pick one:

- **Anthropic (API key)**: your own key, billed to your account.
- **Claude subscription (Claude Code)**: uses your Claude Code plan. Install Claude Code, run `claude` in a terminal and sign in. It is slower to start.
- **OpenAI (API key)**: your own key.
- **xAI Grok (API key)**: your own key.

For a key, paste it and press **Test and save key**. It is saved only if it works, in the system's keychain (Windows Credential Manager on Windows), never in your data file or exports. **Test connection** checks the current choice.

## What is sent

When you press a coach button, Skilltree sends your study progress for that track to the provider. Your session notes are sent only if **Send my session notes to the coach** is on. A score-report screenshot is sent only when you press the button to read it. Procedures are never sent.

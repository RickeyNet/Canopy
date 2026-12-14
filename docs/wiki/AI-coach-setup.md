# AI coach setup

The coach is optional. Everything else works without it. It can plan your day, write practice tests, and go over a practice exam logged in the last 3 days. It appears on **Today**.

## Choose a provider

In **Settings > AI coach**, pick one:

- **Anthropic (API key)**: your own key, billed to your account.
- **Claude subscription (Claude Code)**: uses your Claude Code plan. Install Claude Code, run `claude` in a terminal and sign in. It is slower to start.
- **OpenAI (API key)**: your own key.
- **xAI Grok (API key)**: your own key.

For a key, paste it and press **Test and save key**. It is saved only if it works, in the system's keychain (Windows Credential Manager on Windows), never in your data file or exports. **Test connection** checks the current choice.

## Practice tests

**Quiz me** on Today's coach card writes a mixed test (5, 10 or 20 questions) across your weakest topics, weighted by how weak each one is and its domain's weight. The **Quiz** button on a topic or chapter in **Learn > Blueprint** writes a test on that one. The AI only writes the questions; Canopy checks them (4 different choices, a right answer, why it's right and why each wrong choice is wrong), shuffles the choices, runs the test and scores it.

Take it like an exam: question N of M, choices A-D (press A-D), **Back**, **Next** (or the arrow keys and Enter), **Flag for review** (F), and the question map to jump anywhere. **Submit test** lists any unanswered and flagged questions first. You then get your score by topic and domain, each topic is logged as a quiz session, and the review steps through every question (or the wrong ones only) with why the right answer is right and why your own wrong answer, and each other choice, is wrong. **Explain more** asks the AI about that one question. The last 10 tests can be reviewed again from **History** (**Review test**), and questions asked recently aren't asked again.

A test you leave or close the app on is saved as you go: **Leave test** offers **Save and leave** or **Discard test**. Opening **Quiz me** or a topic's **Quiz** again lists your unfinished tests with **Resume**. Time away between sittings isn't counted as study time, and nothing is logged until you submit. Submitted tests count toward [exam readiness](Exam-readiness) as quiz results; unfinished ones don't.

The prompts are in **Settings > AI coach > Practice-test prompts**, one for cert topics and one for course chapters. Edit them there; **Reset to default** brings back the built-in one.

## What is sent

When you press a coach button, Canopy sends your study progress for that track to the provider. Your session notes are sent only if **Send my session notes to the coach** is on. A score-report screenshot is sent only when you press the button to read it. Procedures are never sent.

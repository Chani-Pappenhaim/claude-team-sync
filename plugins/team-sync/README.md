# team-sync

Lets teammates who work on the same project, each in their own Claude Code, send updates, ask questions and see who is working on what. Each person connects her own conversations to a shared project. The project has a private Slack channel, and messages to named people go to a separate private channel for just them. No other Slack conversation is read.

```
claude plugin install team-sync --marketplace Chani-Pappenhaim/claude-team-sync
```

The installer opens a window with buttons for joining, opening a shared project and connecting conversations. There is nothing to configure. The plugin contacts only `slack.com`, keeps the connection protected by Windows on your computer, and saves only messages that belong to your projects.

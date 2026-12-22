# team-sync

Lets teammates who work on the same project, each in their own Claude Code, send updates, ask questions and see who is working on what. Messages are kept in one private GitHub repository that the team chooses. Messages to named people are encrypted end to end, and every message is signed.

After installing, ask Claude to connect you to the team, and give it the messages repository (`owner/name`) and the name teammates should see. The plugin uses the GitHub sign-in that git already has on the computer, and contacts only `api.github.com`.

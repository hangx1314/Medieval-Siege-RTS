# Localization and release notes

- For each project update, add an entry at the top of `src/releases.js` with a version and matching English (`en`) and Simplified Chinese (`zh`) titles and change bullets. Describe the changes that shipped. Verify the newest entry in both languages in the game's Update log.
- For new or changed interface text, update the source English string and its Chinese translation in `src/i18n.js` in the same change. Verify that the language switch updates the interface during a running match.

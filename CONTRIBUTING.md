# Contributing

Bug reports and ideas are welcome: open an issue with one of the forms. For anything bigger than a small fix, open an issue before a pull request so the approach can be agreed first.

## Development

```sh
npm install
npm test          # compiles, then runs the suite inside a downloaded VS Code
```

Press F5 in VS Code to launch an Extension Development Host, then open `samples/demo.ipynb`.

## Releasing

Pushing a `v*` tag runs the tests, publishes to the VS Code Marketplace through Trusted Publishing, and creates a GitHub release with the `.vsix` and that version's CHANGELOG section as notes.

1. Add a `## <new version>` section to CHANGELOG.md and commit it.
2. `npm version patch -m 'chore: release %s'` (or `minor`): bumps package.json, commits, and tags `v<new version>`.
3. `git push --follow-tags`

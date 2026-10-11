# Contributing

1. Agree on a small task and its acceptance criteria before implementation.
2. Create a short-lived branch from `main`, such as `docs/baseline-setup` or `feature/findings-filter`.
3. Keep changes focused and preserve unrelated work.
4. Run the checks appropriate to the change. Record the exact commands and results, or explain why verification was not possible.
5. Open a pull request and request a teammate's review before merging. Resolve review findings and applicable failing checks.

For changes to validation behavior, compare results against the recorded baseline using the same dataset, rule configuration, and source version. Explain any intended differences.

Until a runnable baseline is imported, documentation and repository setup changes do not establish application correctness.

Review staged files before committing. Do not commit credentials, personal team documents, or materials whose repository-sharing permissions are unresolved.

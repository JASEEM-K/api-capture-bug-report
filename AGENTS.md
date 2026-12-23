# Agent Rules

## Strict Test-First Workflow

1. For any new module, bug fix, or behavior change, write comprehensive test files covering all requirements and edge cases **before** writing or modifying production code.
2. Commit the test files in their own dedicated `test:` commit before editing production code.
3. **Never modify committed test files to make production code pass.** Production code must be written or fixed to satisfy the committed tests.
4. Only update existing test files when the user explicitly requests a change to the specification or behavior itself, in a separate `test:` commit.

## Commit Hygiene

- Keep commits small, focused, and logically grouped using Conventional Commits (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`, `ci:`).
- Branch workflow: `main` holds release-ready code; new features are developed on `beta`.

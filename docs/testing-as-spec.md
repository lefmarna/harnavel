# Testing as specification

See [TADR-0001](adr/template/0001-tests-as-specification.md). Direct review still covers security,
migrations, concurrency, side effects, delivery, and gate changes.

## Responsibilities

- Before adding a test, name the concrete defect it would catch beyond existing checks; omit
  duplicates, implementation restatements, and one-off verification.
- Pest Feature specs own server and Inertia contracts for pages and other endpoints; Playwright owns
  browser smoke and critical flows.
- Test titles are Japanese.
- A spec that scans the whole codebase belongs to the `conventions` group in `tests/Pest.php`. The
  Stop hook runs that group every time, because `--tia` skips such a spec for changes it cannot
  trace, such as a new migration or a PHPDoc-only edit.
- A test that boots the app in a subprocess asserts its exit code, or its HTTP status when a kernel
  handles the request: a boot failure becomes a 500 the other assertions still accept.

## Mutation testing

- Opt deterministic application-logic classes with observable branches in with `mutates()`; omit
  thin wiring and external-I/O orchestration.
- Only tests in files that declare `mutates()` run against mutants, so a test that must kill a
  mutant lives in such a file; several files may declare the same class.
- A declared class with no mutants fails the run: either no declaring file's tests reach it, or
  Pest cannot mutate it, as with enums. Move an enum's decisions into a class to opt them in.
- Kill surviving mutants by strengthening assertions for supported behavior or simplifying the
  implementation. Weakening tests, adding mutation ignores, or removing `mutates()` needs user
  confirmation.

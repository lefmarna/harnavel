# Backend module seams

Service and Repository layers require orchestration beyond single-model CRUD; Fortify Actions
already own their flows and are not wrapped without another purpose. Once a model has a repository,
code outside the model reads and writes it only through the repository, so row locks and test fakes
cover every path. Every repository, read-only ones included, is a
`Repositories/<Model>/<Model>RepositoryContract` bound to its implementation, so tests can replace it
and the binding check sees it.

`app/Params` keeps input normalization framework-independent by leaving HTTP parsing at the
delivery boundary. A `*PageViewModel` extends `PageViewModel` to shape one Inertia page's props and
SEO; a fragment several pages share is a plain `*ViewModel` with `toArray()`. A value a service
returns lives in that service's namespace; only values several layers share go to `app/ValueObjects`.

The `@return` array shape of those methods and of `HandleInertiaRequests::sharedProps()` is the
contract with the frontend: PHPStan checks the PHP side, and `resources/js/types/page-props.ts` is
generated from it (`mise run page-props`) and committed, so a spec rather than a build step catches
drift. Pages receive only a `PageViewModel` that declares its arrays down to the leaves: one
`array<string, mixed>` would drop a page out of the contract unnoticed, so a PHPStan rule rejects
it. The rule does not look inside objects, because Inertia itself types `Inertia::scroll()` as
`ScrollProp<mixed>`. TypeScript cannot compare a handwritten type with PHP, so a spec requires the
page component's parameter to use a generated type. Only a prop generated as `unknown` gets its
shape in the page, as `PageProps & { posts: ... }`. Wayfinder's unreleased next version generates
page props itself; replace this generator once that is stable and reads ViewModels.

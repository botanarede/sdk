# Security policy

## Reporting a vulnerability

Report vulnerabilities privately through GitHub private vulnerability reporting: open the repository's **Security**
tab and choose **Report a vulnerability**
([direct link](https://github.com/botanarede/sdk/security/advisories/new)). Do not open a public issue, pull request or
discussion for a vulnerability.

Include the affected version, the entry point or CLI command involved, and the steps to reproduce.

## Supported versions

Only the latest published `0.x` release receives fixes.

## Scope

Security is enforced server-side; nothing in this package is a security control. Authentication, tenant isolation and
authorization belong to the server that implements this package's contracts. Reports about this package cover, for
example, code that ships in the tarball and should not, unsafe output of the render engine or the CLI, or a dependency
issue.

# CourseKind security

Report suspected vulnerabilities privately to repository maintainers. Use [GitHub private reporting](https://github.com/fakoli/coursekind/security/advisories/new) if available or a maintainer’s published private contact. For a hosted incident, contact the deployment operator directly. Keep sensitive details out of public issues. Include the affected revision, local or hosted mode, observed impact and a minimal reproduction with synthetic data. Remove credentials, assertions, cookies and learner text.

## What needs protection

- Treat progress, teaching conversations, locked answers, stored provider credentials, uploads and backups as private. Keep keys outside Git, browser builds and bug reports. Use separate keys for signing, encryption and local token configuration.
- Restrict hosted traffic to the authenticated gateway. Keep TLS verification enabled and deny direct network access to the origin. Grant access only to intended learners. A public course is discoverable within that installation.
- Review content before sharing. Avoid personal data in prompts. A configured provider may receive lesson material and learner responses. Review its retention and billing settings. A generated assessment is advisory.
- Restrict access to the host and persistent volume. Revoking a gateway grant stops access but leaves saved data. Arrange removal and backup retention with the operator.

Use current main for fixes. See [operations](docs/operations.md) for rollout and key rotation. For suspected compromise, isolate the affected route, preserve restricted evidence, revoke exposed credentials and sessions, and verify access boundaries before restoring service.

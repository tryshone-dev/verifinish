# Final publication checklist

A checked technical item does not itself authorize publication.

## Verified or completed

- [x] Isolated release workspace is named `verifinish`; no private business repository was modified.
- [x] Owner attested to independent development using personal resources and authorized Apache License 2.0.
- [x] Owner attestation is explicitly distinguished from independent legal verification.
- [x] Official Apache License 2.0 text is present in root `LICENSE`; package metadata uses `Apache-2.0`.
- [x] No known incompatible source or dependency license was found.
- [x] Core has zero runtime dependencies.
- [x] Project, package, documentation, examples, demonstration, integration, and release materials use Verifinish and `0.1.0-alpha.1`.
- [x] DCO 1.1 contributor sign-off process and Contributor Covenant 2.1 are prepared.
- [x] The monitored project contact `verifinish@gmail.com` is present in the security and conduct policies.
- [x] Five-business-day acknowledgement and ten-business-day triage targets are stated as proposed targets subject to final owner approval.
- [x] Restart/duplicate-execution, non-production, unauthenticated-trust-boundary, and no-exactly-once limitations remain prominent.
- [x] Narrow GitHub, npm, web, USPTO, and WIPO name searches were completed and limitations documented.
- [x] A clean local Git repository was initialized without copying private history.
- [x] Dedicated working-tree and full-history secret scans were run on the initialized repository. See the release-readiness report for exact results.
- [x] Clean installs, tests, coverage, 1,000-scenario simulation, demo, isolated SDK integration, audits, package inspection, and fresh-consumer import were repeated on the final candidate. See the release-readiness report.
- [x] No public remote was configured; no repository, release, or npm package was published.

## Owner input still required

- [ ] Confirm the stated five-business-day acknowledgement and ten-business-day triage targets are realistic.
- [x] Public Git commits use the `tryshone-dev` account name and its GitHub noreply address rather than a private email address.
- [ ] Approve the exact final commit and package digest after the placeholders and naming decision are closed.
- [ ] Give explicit final authorization to create/configure the GitHub repository and publish the GitHub release.
- [x] npm publication remains disabled with `private: true`; it is outside this GitHub release authorization.

## Professional legal review or explicit risk decision

- [ ] Review and explicitly approve `legal/VERIFINISH-NAME-RISK-ACCEPTANCE.md`, or obtain professional clearance before publication.
- [ ] If warranted by employment or commercial circumstances, independently review chain of title, assignment terms, and Apache-2.0 patent authority.
- [ ] Confirm whether the owner wants a public copyright notice or project `NOTICE`; neither is currently required by a found third-party notice obligation.

## Release-operator checks after blockers close

- [x] Replace contact placeholders and include the changes in the final DCO-signed-off release commit.
- [ ] Repeat `npm ci` in root and integration directories, then `npm run verify:release`.
- [ ] Repeat `npm audit` for both lockfiles.
- [ ] Run Gitleaks against the working tree and `git log -p --all`; require zero unresolved findings.
- [ ] Inspect `npm pack --dry-run` and install the actual tarball in a fresh temporary consumer.
- [ ] Confirm `git status --short` is empty and record the exact commit and tarball digest.
- [ ] Repeat GitHub and npm exact-name availability checks immediately before reservation.
- [ ] Create the repository privately first; enable private vulnerability reporting, branch protection, required CI, two-factor authentication, and least-privilege publishing.
- [ ] Obtain final owner authorization, then change visibility and create `v0.1.0-alpha.1`—not before.

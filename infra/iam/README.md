# IAM for setting up pittman.dev

Policies for the person who runs the AWS CLI and Terraform (`andrew-cli`). Signing the CLI in with `aws login` also needs the AWS managed policy `SignInLocalDevelopmentAccess` on the same user. GitHub Actions gets its own, much narrower role, which Terraform creates; it never uses these.

All of these are created and changed by hand in the IAM console, signed in as the account's root user (or another admin), never by Terraform and never as `andrew-cli`: the bootstrap policy forbids `andrew-cli` from creating or editing policies, so it can't loosen its own limits.

| File | Policy name | Attach to `andrew-cli` |
|---|---|---|
| `discovery-readonly.json` | `pittman-discovery-readonly` | when you want a read-only look at the hosting (CloudFront, S3, Route 53, ACM) |
| `terraform-bootstrap.json` | `pittman-terraform-bootstrap` | while running Terraform for the site: the bucket, CloudFront, the state bucket and the GitHub deploy role |
| `terraform-resume.json` | `pittman-terraform-resume` | only while building phase 2, the resume download (Lambda, its bucket, the password in Parameter Store) |
| `terraform-analytics.json` | `pittman-terraform-analytics` | only while building or changing phase 3, analytics (the Lightsail server, its DNS record, the backup bucket) |
| `analytics-backup-user.json` | `pittman-analytics-backup` | never: it's the only permission of the `pittman-analytics-backup` user, whose access key lives on the analytics server and can only upload new backups |
| `role-boundary.json` | `pittman-role-boundary` | never: it's a permissions boundary for roles, not a policy for people |

Detach each Terraform policy when you're done with that work.

## The role boundary

Terraform creates roles (the GitHub deploy role now, a Lambda role in phase 2). Being able to create a role and write its permissions is normally enough to make an admin role and take it on. To rule that out, every `pittman-*` role must carry `pittman-role-boundary`:

- `terraform-bootstrap.json` only lets `andrew-cli` create a role, or change its permissions, when the role carries that boundary (`RolesOnlyWithTheBoundary`), and never lets it remove a boundary or edit any policy (`KeepTheBoundary`).
- A role's real permissions are what its own policy allows **and** the boundary allows. So whatever a `pittman-*` role is given, it can never do more than `role-boundary.json` lists: updating the site's files and clearing its CloudFront cache (the deploy role), and reading the resume, its password hash and writing its log (the resume function).

When a new role needs more (phase 2's Lambda needs to read its bucket and the password), add exactly that to `role-boundary.json` and update `pittman-role-boundary` in the console, as root.

Lightsail and parts of CloudFront don't support narrowing by resource, so those lines use `*`.

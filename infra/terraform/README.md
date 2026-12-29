# Terraform for pittman.dev

Everything AWS-side for the site, as code. Run from your Mac with the `andrew-cli` user, with all three Terraform policies attached while you work (`pittman-terraform-bootstrap`, `-resume` and `-analytics`; see [`../iam/README.md`](../iam/README.md)). `plan` and `apply` check every resource, not only the ones you changed, so a missing policy shows up as access errors or as resources Terraform thinks were deleted.

## Credentials

`aws login` sessions are read by the AWS CLI; for Terraform, expose them as a process profile once, in `~/.aws/config`:

```ini
[profile pittman-tf]
credential_process = aws configure export-credentials --profile pittman --format process
region = us-east-1
```

Then, after `aws login --profile pittman`: `export AWS_PROFILE=pittman-tf`.

## First time

```bash
brew tap hashicorp/tap && brew install hashicorp/tap/terraform
npm run tf:init      # from the repo root; same as terraform init in infra/terraform
npm run tf:plan
```

The state (what Terraform manages) lives in the `pittman-tfstate-211125600097` bucket, which `bootstrap/` made once. The site's bucket and distribution were set up by hand in 2024 and imported into that state in Dec 2026, so `plan` on an up-to-date checkout shows no changes. The values GitHub needs (Settings → Secrets and variables → Actions → Variables):

| Variable | Value |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | `terraform output -raw deploy_role_arn` |
| `SITE_BUCKET` | `pittmanportfolio` |
| `DISTRIBUTION_ID` | `EDYJJ0B4WDLN7` |

## The private bucket

CloudFront reads the site bucket privately (Origin Access Control); the bucket policy lets only this distribution read it, and the bucket blocks all public access. Because a private bucket doesn't serve index pages or know the app's routes, the CloudFront Function in `functions/routes.js` does that on every request (tested in `tests/unit/cloudfront-routes.test.js`).

## Resume download

`resume.tf` builds it: a private bucket for the PDF, the function in `functions/resume/handler.py` (Python, with tests in `test_handler.py`), its role and 30-day log, and the `/api/resume` route in `site.tf`. The PDF and the password are kept out of Terraform and git:

```bash
# put up (or replace) the resume; earlier versions are kept in the bucket
aws s3 cp path/to/AndrewPittman_Resume.pdf s3://pittman-resume-211125600097/resume.pdf

# set or change the password (asked for, never shown or saved; only its hash goes to Parameter Store)
python3 infra/terraform/functions/resume/set-password.py

# who downloaded, or tried to (time, result, IP address, browser), last 7 days
aws logs tail /aws/lambda/pittman-resume --since 7d --format short | grep resume_download
```

A new password takes effect within about 5 minutes. The PDF has to stay under about 4 MB (the function's reply limit).

## Analytics

`analytics.tf` builds the Umami server at analytics.pittman.dev (Lightsail), its DNS record and its backup bucket; `site.tf` routes the tracking paths `pittman.dev/t/*` to it through CloudFront, with `functions/viewer-ip.js` passing on the visitor's address. Setup, updates and restoring are in [`../analytics/README.md`](../analytics/README.md). It needs `ssh_from` in `terraform.tfvars` (git-ignored) before `plan` works.

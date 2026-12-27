# Terraform for pittman.dev

Everything AWS-side for the site, as code. Run from your Mac with the `andrew-cli` user, with the `pittman-terraform-bootstrap` policy attached while you work (see `../iam`).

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
cd infra/terraform && terraform init
terraform plan
```

The state (what Terraform manages) lives in the `pittman-tfstate-211125600097` bucket, which `bootstrap/` made once. The site's bucket and distribution were set up by hand in 2024 and imported into that state in Dec 2026, so `plan` on an up-to-date checkout shows no changes. The values GitHub needs (Settings → Secrets and variables → Actions → Variables):

| Variable | Value |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | `terraform output -raw deploy_role_arn` |
| `SITE_BUCKET` | `pittmanportfolio` |
| `DISTRIBUTION_ID` | `EDYJJ0B4WDLN7` |

## The private bucket

CloudFront reads the site bucket privately (Origin Access Control); the bucket policy lets only this distribution read it, and the bucket blocks all public access. Because a private bucket doesn't serve index pages or know the app's routes, the CloudFront Function in `functions/routes.js` does that on every request (tested in `tests/unit/cloudfront-routes.test.js`).

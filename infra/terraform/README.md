# Terraform for pittman.dev

Everything AWS-side for the site, as code. Run from your Mac with the `andrew-cli` user, with the
`pittman-terraform-bootstrap` policy attached while you work (see `../iam`).

## Credentials

`aws login` sessions are read by the AWS CLI; for Terraform, expose them as a process profile once, in
`~/.aws/config`:

```ini
[profile pittman-tf]
credential_process = aws configure export-credentials --profile pittman --format process
region = us-east-1
```

Then, after `aws login --profile pittman`: `export AWS_PROFILE=pittman-tf`.

## First time

```bash
brew tap hashicorp/tap && brew install hashicorp/tap/terraform
cd infra/terraform/bootstrap && terraform init && terraform apply   # the state bucket
cd .. && terraform init
terraform plan -generate-config-out=imported.tf                     # writes the live bucket + CDN as code
```

Review `imported.tf` (or send it over), then `terraform plan` again: it should only **add** the GitHub
sign-in provider and deploy role, and **import** the bucket and distribution with no changes. Then
`terraform apply`, and put the outputs in GitHub (Settings → Secrets and variables → Actions → Variables):

| Variable | Value |
|---|---|
| `AWS_DEPLOY_ROLE_ARN` | `terraform output -raw deploy_role_arn` |
| `SITE_BUCKET` | `pittmanportfolio` |
| `DISTRIBUTION_ID` | `EDYJJ0B4WDLN7` |

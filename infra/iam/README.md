# IAM for setting up pittman.dev

Two policies for the person (or SSO permission set) that runs the AWS CLI and Terraform.
Signing the CLI in with `aws login` also needs the AWS managed policy `SignInLocalDevelopmentAccess`
on the same user. GitHub Actions
gets its own, much narrower role, which Terraform creates; it never uses these.

- `discovery-readonly.json`: read-only look at the current hosting (CloudFront, S3, Route 53, ACM).
- `terraform-bootstrap.json`: what Terraform needs to build the pipeline role, the resume download
  (Lambda, private bucket, Parameter Store), the analytics server (Lightsail, ECR) and the CloudFront and DNS
  changes. Everything it creates is named `pittman-*`. Replace `ACCOUNT_ID`, `REGION`, `SITE_BUCKET`,
  `DISTRIBUTION_ID` and `HOSTED_ZONE_ID` before use.

Lightsail and parts of CloudFront don't support narrowing by resource, so those lines use `*`.
Detach the bootstrap policy when Terraform isn't being run.

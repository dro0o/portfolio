# pittman.dev: the existing site (S3 bucket behind CloudFront, DNS in Route 53, registrar Namecheap),
# brought under Terraform, plus the role GitHub Actions deploys with.

locals {
  account_id         = "211125600097"
  domain             = "pittman.dev"
  site_bucket        = "pittmanportfolio"
  distribution_id    = "EDYJJ0B4WDLN7"
  github_repo        = "dro0o/portfolio"
  deploy_branch      = "main"
  deploy_environment = "production" # the GitHub environment the deploy job runs in (ci.yml), limited to main
  # the cap every pittman-* role must carry (infra/iam/role-boundary.json, created by hand, not by Terraform)
  role_boundary = "arn:aws:iam::${local.account_id}:policy/pittman-role-boundary"
}

data "aws_route53_zone" "site" {
  name = local.domain
}

# The bucket and distribution already exist and serve the live site. These import blocks adopt them as
# they are; the first `terraform plan -generate-config-out=imported.tf` writes their settings out as
# code, which is then reviewed and kept in imported.tf. Nothing about them changes on that first apply.
import {
  to = aws_s3_bucket.site
  id = local.site_bucket
}

import {
  to = aws_cloudfront_distribution.site
  id = local.distribution_id
}

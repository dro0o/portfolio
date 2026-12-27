# pittman.dev: the site (S3 bucket behind CloudFront, DNS in Route 53, registrar Namecheap) and the role
# GitHub Actions deploys with. The bucket and distribution were set up by hand in 2024 and imported into
# Terraform in Dec 2026.

locals {
  account_id         = "211125600097"
  domain             = "pittman.dev"
  site_bucket        = "pittmanportfolio"
  distribution_id    = "EDYJJ0B4WDLN7"
  github_repo        = "dro0o/portfolio"
  deploy_environment = "production" # the GitHub environment the deploy job runs in (ci.yml), limited to main
  # the cap every pittman-* role must carry (infra/iam/role-boundary.json, created by hand, not by Terraform)
  role_boundary = "arn:aws:iam::${local.account_id}:policy/pittman-role-boundary"
}

data "aws_route53_zone" "site" {
  name = local.domain
}

# GitHub Actions signs in with short-lived OIDC tokens: no AWS keys in GitHub. Only the deploy job in this
# repo can take the deploy role, and the role can only update the site's files and clear the cache.
#
# The deploy job runs in the GitHub environment "production", so GitHub signs its token as
# repo:<owner>/<repo>:environment:production (not :ref:refs/heads/main). That environment is limited to
# the main branch in the repo's settings (Settings → Environments → production → Deployment branches).

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

data "aws_iam_policy_document" "deploy_trust" {
  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = ["repo:${local.github_repo}:environment:${local.deploy_environment}"]
    }
  }
}

resource "aws_iam_role" "deploy" {
  name                 = "pittman-github-deploy"
  description          = "GitHub Actions (${local.github_repo}, ${local.deploy_environment} environment) deploys pittman.dev"
  assume_role_policy   = data.aws_iam_policy_document.deploy_trust.json
  max_session_duration = 3600
  # whatever its own policy says, the role can never do more than the boundary allows
  permissions_boundary = local.role_boundary
}

data "aws_iam_policy_document" "deploy" {
  statement {
    sid       = "ListSite"
    actions   = ["s3:ListBucket"]
    resources = ["arn:aws:s3:::${local.site_bucket}"]
  }
  statement {
    sid       = "WriteSite"
    actions   = ["s3:PutObject", "s3:DeleteObject", "s3:GetObject"]
    resources = ["arn:aws:s3:::${local.site_bucket}/*"]
  }
  statement {
    sid       = "ClearCache"
    actions   = ["cloudfront:CreateInvalidation", "cloudfront:GetInvalidation"]
    resources = ["arn:aws:cloudfront::${local.account_id}:distribution/${local.distribution_id}"]
  }
}

resource "aws_iam_role_policy" "deploy" {
  name   = "deploy-site"
  role   = aws_iam_role.deploy.id
  policy = data.aws_iam_policy_document.deploy.json
}

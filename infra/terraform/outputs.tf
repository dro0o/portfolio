output "deploy_role_arn" {
  description = "GitHub repo variable AWS_DEPLOY_ROLE_ARN"
  value       = aws_iam_role.deploy.arn
}

output "hosted_zone_id" {
  value = data.aws_route53_zone.site.zone_id
}

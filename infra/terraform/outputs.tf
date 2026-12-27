output "deploy_role_arn" {
  description = "GitHub repo variable AWS_DEPLOY_ROLE_ARN"
  value       = aws_iam_role.deploy.arn
}

output "hosted_zone_id" {
  value = data.aws_route53_zone.site.zone_id
}

output "resume_bucket" {
  description = "Upload the resume PDF here: aws s3 cp <file> s3://<bucket>/resume.pdf"
  value       = aws_s3_bucket.resume.id
}

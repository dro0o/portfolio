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

output "analytics_ip" {
  description = "The analytics server's address (analytics.pittman.dev points here)"
  value       = aws_lightsail_static_ip.analytics.ip_address
}

output "analytics_backup_bucket" {
  value = aws_s3_bucket.analytics_backup.id
}

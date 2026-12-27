# The password-protected resume download (https://pittman.dev/api/resume).
#
#   browser --POST password--> CloudFront /api/resume --signed--> Lambda function URL --> checks the hash in
#   Parameter Store --> reads the PDF from the private resume bucket --> sends it back
#
# Not managed here, on purpose: the password hash (set with functions/resume/set-password.py, so the
# password never appears in Terraform's state) and the PDF itself (uploaded with `aws s3 cp`).

locals {
  resume_bucket = "pittman-resume-${local.account_id}"
  resume_key    = "resume.pdf"
  resume_param  = "/pittman/resume-password-hash"
}

# ---- The PDF, in a bucket nothing but the function can read ----

resource "aws_s3_bucket" "resume" {
  bucket = local.resume_bucket
}

resource "aws_s3_bucket_public_access_block" "resume" {
  bucket                  = aws_s3_bucket.resume.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "resume" {
  bucket = aws_s3_bucket.resume.id
  rule { object_ownership = "BucketOwnerEnforced" }
}

# older uploads are kept, so a replaced resume can be brought back
resource "aws_s3_bucket_versioning" "resume" {
  bucket = aws_s3_bucket.resume.id
  versioning_configuration { status = "Enabled" }
}

# ---- The function ----

data "archive_file" "resume" {
  type        = "zip"
  source_file = "${path.module}/functions/resume/handler.py"
  output_path = "${path.module}/.build/resume.zip"
}

resource "aws_cloudwatch_log_group" "resume" {
  name              = "/aws/lambda/pittman-resume"
  retention_in_days = 30
}

data "aws_iam_policy_document" "resume_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["lambda.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "resume" {
  name                 = "pittman-resume-function"
  description          = "The resume download function on pittman.dev"
  assume_role_policy   = data.aws_iam_policy_document.resume_trust.json
  permissions_boundary = local.role_boundary
}

# read the one PDF and the one hash, and write its own log; nothing else
data "aws_iam_policy_document" "resume" {
  statement {
    sid       = "ReadResume"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.resume.arn}/${local.resume_key}"]
  }
  statement {
    sid       = "ReadPasswordHash"
    actions   = ["ssm:GetParameter"]
    resources = ["arn:aws:ssm:us-east-1:${local.account_id}:parameter${local.resume_param}"]
  }
  statement {
    sid       = "DecryptThroughParameterStore"
    actions   = ["kms:Decrypt"]
    resources = ["*"]
    condition {
      test     = "StringEquals"
      variable = "kms:ViaService"
      values   = ["ssm.us-east-1.amazonaws.com"]
    }
  }
  statement {
    sid       = "WriteLog"
    actions   = ["logs:CreateLogStream", "logs:PutLogEvents"]
    resources = ["${aws_cloudwatch_log_group.resume.arn}:*"]
  }
}

resource "aws_iam_role_policy" "resume" {
  name   = "resume-download"
  role   = aws_iam_role.resume.id
  policy = data.aws_iam_policy_document.resume.json
}

resource "aws_lambda_function" "resume" {
  function_name    = "pittman-resume"
  description      = "Checks the password and sends the resume PDF"
  role             = aws_iam_role.resume.arn
  runtime          = "python3.12"
  architectures    = ["arm64"]
  handler          = "handler.handler"
  filename         = data.archive_file.resume.output_path
  source_code_hash = data.archive_file.resume.output_base64sha256
  memory_size      = 256
  timeout          = 10

  environment {
    variables = {
      BUCKET         = aws_s3_bucket.resume.id
      KEY            = local.resume_key
      PASSWORD_PARAM = local.resume_param
      FILENAME       = "AndrewPittman_Resume.pdf"
    }
  }

  depends_on = [aws_cloudwatch_log_group.resume, aws_iam_role_policy.resume]
}

# The function's own address. It only answers requests signed by AWS (AWS_IAM), and only CloudFront may
# sign them (the two permissions below), so the function can't be called around CloudFront.
resource "aws_lambda_function_url" "resume" {
  function_name      = aws_lambda_function.resume.function_name
  authorization_type = "AWS_IAM"
}

resource "aws_lambda_permission" "resume_url" {
  statement_id           = "CloudFrontCallsTheUrl"
  action                 = "lambda:InvokeFunctionUrl"
  function_name          = aws_lambda_function.resume.function_name
  principal              = "cloudfront.amazonaws.com"
  source_arn             = aws_cloudfront_distribution.site.arn
  function_url_auth_type = "AWS_IAM"
}

resource "aws_lambda_permission" "resume_invoke" {
  statement_id  = "CloudFrontInvokes"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.resume.function_name
  principal     = "cloudfront.amazonaws.com"
  source_arn    = aws_cloudfront_distribution.site.arn
}

# CloudFront signs its requests to the function URL
resource "aws_cloudfront_origin_access_control" "resume" {
  name                              = "pittman-resume"
  description                       = "CloudFront calls the resume function"
  origin_access_control_origin_type = "lambda"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

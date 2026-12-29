# The live site, adopted as it was set up by hand in Feb 2024 (from `plan -generate-config-out`, cleaned
# up: read-only attributes removed), since then changed here.

resource "aws_s3_bucket" "site" {
  bucket = local.site_bucket
  # Encryption is left as it was set up and isn't managed here.
  lifecycle { prevent_destroy = true }
}

# Only this distribution may read the bucket (and list it, so a missing file is a 404, not a 403).
data "aws_iam_policy_document" "site_bucket" {
  statement {
    sid       = "CloudFrontReads"
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.site.arn}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.site.arn]
    }
  }
  statement {
    sid       = "CloudFrontLists"
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.site.arn]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.site.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id
  policy = data.aws_iam_policy_document.site_bucket.json
}

# No public access to the bucket, ever.
resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = aws_s3_bucket.site.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
  depends_on              = [aws_s3_bucket_policy.site]
}

# CloudFront signs its requests to the bucket, so the bucket can tell it apart from everyone else.
resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "pittman-site"
  description                       = "CloudFront reads the pittman.dev bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

# Runs at CloudFront on every request: maps folders to their index.html and app routes (/projects,
# /resume, ...) to the app, which a private bucket no longer does by itself. See functions/routes.js.
resource "aws_cloudfront_function" "routes" {
  name    = "pittman-routes"
  runtime = "cloudfront-js-2.0"
  comment = "Folders to index.html, app routes to /index.html"
  publish = true
  code    = file("${path.module}/functions/routes.js")
}

# Runs at CloudFront on the Umami tracking paths (/t/*): passes the visitor's address on to the analytics
# server, which otherwise sees only CloudFront's. See functions/viewer-ip.js.
resource "aws_cloudfront_function" "viewer_ip" {
  name    = "pittman-viewer-ip"
  runtime = "cloudfront-js-2.0"
  comment = "Visitor address to the analytics server as x-viewer-ip"
  publish = true
  code    = file("${path.module}/functions/viewer-ip.js")
}

resource "aws_cloudfront_distribution" "site" {
  aliases         = [local.domain]
  enabled         = true
  is_ipv6_enabled = true
  http_version    = "http2and3"
  price_class     = "PriceClass_All"

  # the bucket itself, read privately over HTTPS
  origin {
    origin_id                = "pittmanportfolios3"
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
    connection_attempts      = 3
    connection_timeout       = 10
  }

  # the resume function (resume.tf), reached at /api/resume
  origin {
    origin_id                = "resume-api"
    domain_name              = trimsuffix(trimprefix(aws_lambda_function_url.resume.function_url, "https://"), "/")
    origin_access_control_id = aws_cloudfront_origin_access_control.resume.id
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  # the analytics server (analytics.tf), reached at /t/*; Caddy there has its own certificate
  origin {
    origin_id   = "analytics"
    domain_name = local.analytics_host
    custom_origin_config {
      http_port              = 80
      https_port             = 443
      origin_protocol_policy = "https-only"
      origin_ssl_protocols   = ["TLSv1.2"]
    }
  }

  # /api/resume: never cached, and the request (POST body, headers) goes to the function as sent
  ordered_cache_behavior {
    path_pattern             = "/api/resume"
    target_origin_id         = "resume-api"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = false
    cache_policy_id          = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" # AWS managed "CachingDisabled"
    origin_request_policy_id = "b689b0a8-53d0-40ab-baf2-68738e2966ac" # AWS managed "AllViewerExceptHostHeader"
    viewer_protocol_policy   = "https-only"
  }

  # /t/s.js: Umami's tracking script, cached as its own Cache-Control header allows (a day)
  ordered_cache_behavior {
    path_pattern           = "/t/s.js"
    target_origin_id       = "analytics"
    allowed_methods        = ["GET", "HEAD"]
    cached_methods         = ["GET", "HEAD"]
    compress               = true
    cache_policy_id        = "658327ea-f89d-4fab-a63d-7e88639e58f6" # AWS managed "CachingOptimized"
    viewer_protocol_policy = "https-only"
  }

  # /t/e: where the script sends visits and events; never cached, sent on with the visitor's headers
  # (browser, language) and address (functions/viewer-ip.js)
  ordered_cache_behavior {
    path_pattern             = "/t/*"
    target_origin_id         = "analytics"
    allowed_methods          = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods           = ["GET", "HEAD"]
    compress                 = false
    cache_policy_id          = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" # AWS managed "CachingDisabled"
    origin_request_policy_id = "b689b0a8-53d0-40ab-baf2-68738e2966ac" # AWS managed "AllViewerExceptHostHeader"
    viewer_protocol_policy   = "https-only"
    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.viewer_ip.arn
    }
  }

  default_cache_behavior {
    target_origin_id = "pittmanportfolios3"
    allowed_methods  = ["GET", "HEAD"]
    cached_methods   = ["GET", "HEAD"]
    compress         = true
    # AWS managed "CachingOptimized": CloudFront keeps each file as long as its Cache-Control header
    # allows. The deploy (ci.yml) gives every file a year at CloudFront (s-maxage) while browsers check
    # back on each visit for all but the fingerprinted assets/; files without a header, like the
    # hand-deployed spatialanalysis/, are kept a day. Every deploy clears the whole cache, so a new
    # version still shows up at once. Query strings and cookies are left out of the cache key.
    cache_policy_id = "658327ea-f89d-4fab-a63d-7e88639e58f6"
    # plain http:// visits get a permanent redirect to https://
    viewer_protocol_policy = "redirect-to-https"
    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.routes.arn
    }
  }

  # anything that isn't a page or file of the site gets the styled not-found page (public/404.html),
  # still with a 404 status so search engines and the smoke test see it as missing
  custom_error_response {
    error_code            = 404
    response_code         = 404
    response_page_path    = "/404.html"
    error_caching_min_ttl = 60
  }

  restrictions {
    geo_restriction { restriction_type = "none" }
  }

  viewer_certificate {
    acm_certificate_arn      = "arn:aws:acm:us-east-1:${local.account_id}:certificate/d54f3cd6-6b26-4ace-ba56-3aa4a19fb9a2"
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }

  lifecycle { prevent_destroy = true }
}

# The live site, adopted as it was set up by hand in Feb 2024 (from `plan -generate-config-out`, cleaned
# up: read-only attributes removed), since then changed here.

resource "aws_s3_bucket" "site" {
  bucket = local.site_bucket
  # Website hosting (index.html), the public-read bucket policy and encryption are left as they are and
  # not managed here yet; CloudFront reads the bucket through its website endpoint.
  lifecycle { prevent_destroy = true }
}

resource "aws_cloudfront_distribution" "site" {
  aliases         = [local.domain]
  enabled         = true
  is_ipv6_enabled = true
  http_version    = "http2and3"
  price_class     = "PriceClass_All"

  origin {
    origin_id           = "pittmanportfolios3"
    domain_name         = "${local.site_bucket}.s3-website-us-east-1.amazonaws.com"
    connection_attempts = 3
    connection_timeout  = 10
    custom_origin_config {
      http_port                = 80
      https_port               = 443
      origin_protocol_policy   = "http-only" # S3 website endpoints only speak HTTP
      origin_ssl_protocols     = ["SSLv3", "TLSv1", "TLSv1.1", "TLSv1.2"] # unused with http-only
      origin_keepalive_timeout = 5
      origin_read_timeout      = 30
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
  }

  # app routes like /projects aren't files: S3 says 404 and CloudFront serves the app instead
  custom_error_response {
    error_code            = 404
    response_code         = 200
    response_page_path    = "/index.html"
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

terraform {
  required_version = ">= 1.10"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 6.0" }
    # zips the resume function (resume.tf)
    archive = { source = "hashicorp/archive", version = "~> 2.7" }
  }
  # state in the bucket made by ./bootstrap; use_lockfile locks with S3 itself (no DynamoDB table)
  backend "s3" {
    bucket       = "pittman-tfstate-211125600097"
    key          = "pittman.dev/terraform.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}

provider "aws" {
  region = "us-east-1" # CloudFront certificates and the site bucket both live here
  default_tags { tags = { project = "pittman.dev", managed_by = "terraform" } }
}

# Umami analytics at https://analytics.pittman.dev: one Lightsail server running Umami, Postgres, Caddy and
# oauth2-proxy in Docker (their files and setup are in infra/analytics), its DNS record, and the bucket
# its nightly database backups go to.
#
# Not managed here, on purpose: the server's secrets (made on the server at first boot, or put there over
# SSH), the Google sign-in client and the backup user's access key (created by hand, see infra/iam).

locals {
  analytics_host   = "analytics.${local.domain}"
  analytics_backup = "pittman-analytics-backup-${local.account_id}"
}

variable "ssh_public_key" {
  description = "Public key (path) you SSH into the analytics server with"
  type        = string
  default     = "~/.ssh/id_ed25519.pub"
}

variable "ssh_from" {
  description = "Where SSH to the analytics server is allowed from, e.g. [\"203.0.113.7/32\"] (set in terraform.tfvars, git-ignored)"
  type        = list(string)
}

# ---- The server ----

# each Lightsail resource gets its own name: Lightsail refused a key pair named like the static IP
resource "aws_lightsail_key_pair" "analytics" {
  name       = "pittman-analytics-key"
  public_key = file(pathexpand(var.ssh_public_key))
}

resource "aws_lightsail_instance" "analytics" {
  name              = "pittman-analytics"
  availability_zone = "us-east-1a"
  blueprint_id      = "ubuntu_24_04"
  bundle_id         = "micro_3_0" # 1 GB memory, 2 vCPUs, 40 GB disk
  ip_address_type   = "ipv4"
  key_pair_name     = aws_lightsail_key_pair.analytics.name
  # runs once, as root, when the server is first created
  user_data = file("${path.module}/../analytics/first-boot.sh")

  lifecycle {
    # the database lives on this server: replacing it means restoring from the backup bucket
    prevent_destroy = true
    ignore_changes  = [user_data]
  }
}

resource "aws_lightsail_static_ip" "analytics" {
  name = "pittman-analytics-ip"
}

resource "aws_lightsail_static_ip_attachment" "analytics" {
  static_ip_name = aws_lightsail_static_ip.analytics.name
  instance_name  = aws_lightsail_instance.analytics.name
}

# the server's firewall: web traffic from anywhere, SSH only from var.ssh_from and the Lightsail console
resource "aws_lightsail_instance_public_ports" "analytics" {
  instance_name = aws_lightsail_instance.analytics.name

  port_info {
    protocol  = "tcp"
    from_port = 80
    to_port   = 80
    cidrs     = ["0.0.0.0/0"]
  }
  port_info {
    protocol  = "tcp"
    from_port = 443
    to_port   = 443
    cidrs     = ["0.0.0.0/0"]
  }
  port_info {
    protocol          = "tcp"
    from_port         = 22
    to_port           = 22
    cidrs             = var.ssh_from
    cidr_list_aliases = ["lightsail-connect"]
  }
}

resource "aws_route53_record" "analytics" {
  zone_id = data.aws_route53_zone.site.zone_id
  name    = local.analytics_host
  type    = "A"
  ttl     = 300
  records = [aws_lightsail_static_ip.analytics.ip_address]
}

# ---- Backups: one file, every night's upload kept as a version for 30 days ----

resource "aws_s3_bucket" "analytics_backup" {
  bucket = local.analytics_backup
}

resource "aws_s3_bucket_public_access_block" "analytics_backup" {
  bucket                  = aws_s3_bucket.analytics_backup.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_ownership_controls" "analytics_backup" {
  bucket = aws_s3_bucket.analytics_backup.id
  rule { object_ownership = "BucketOwnerEnforced" }
}

resource "aws_s3_bucket_versioning" "analytics_backup" {
  bucket = aws_s3_bucket.analytics_backup.id
  versioning_configuration { status = "Enabled" }
}

resource "aws_s3_bucket_lifecycle_configuration" "analytics_backup" {
  bucket     = aws_s3_bucket.analytics_backup.id
  depends_on = [aws_s3_bucket_versioning.analytics_backup]

  rule {
    id     = "keep-30-days"
    status = "Enabled"
    filter { prefix = "umami/" }
    # a version is kept 30 days after a newer upload replaces it; the newest is always kept
    noncurrent_version_expiration { noncurrent_days = 30 }
    abort_incomplete_multipart_upload { days_after_initiation = 1 }
  }
}

"""The resume download behind https://pittman.dev/api/resume (a Lambda function URL that only CloudFront can call).

POST {"password": "..."} -> the resume PDF if the password matches, 401 if not.

The password itself is never stored: Parameter Store holds an scrypt hash of it (set-password.py writes it).
A wrong password waits a moment before answering, so guessing is slow. Each attempt is logged (time, result, visitor's IP address and browser); the log is kept
30 days.
"""
import base64
import hashlib
import hmac
import json
import os
import time

BUCKET = os.environ.get("BUCKET", "")
KEY = os.environ.get("KEY", "resume.pdf")
PARAM = os.environ.get("PASSWORD_PARAM", "/pittman/resume-password-hash")
FILENAME = os.environ.get("FILENAME", "resume.pdf")
FAIL_DELAY = 1.5  # seconds a wrong password waits
CACHE_SECONDS = 300  # how long a warm copy keeps the hash before reading it again

_cache = {"hash": None, "at": 0.0}


def hash_password(password, salt=None, n=2**15, r=8, p=1):
    """'scrypt$n$r$p$salt$hash' (salt and hash in base64): what set-password.py stores."""
    salt = salt or os.urandom(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=n, r=r, p=p, maxmem=64 * 1024 * 1024, dklen=32)
    return "scrypt$%d$%d$%d$%s$%s" % (n, r, p, base64.b64encode(salt).decode(), base64.b64encode(digest).decode())


def check_password(password, stored):
    try:
        scheme, n, r, p, salt, expected = stored.split("$")
        if scheme != "scrypt":
            return False
        digest = hashlib.scrypt(password.encode(), salt=base64.b64decode(salt), n=int(n), r=int(r), p=int(p),
                                maxmem=64 * 1024 * 1024, dklen=32)
        return hmac.compare_digest(digest, base64.b64decode(expected))
    except (ValueError, TypeError):
        return False


def _stored_hash():
    if _cache["hash"] is None or time.time() - _cache["at"] > CACHE_SECONDS:
        import boto3  # only in Lambda; the tests never need it
        value = boto3.client("ssm").get_parameter(Name=PARAM, WithDecryption=True)["Parameter"]["Value"]
        _cache.update(hash=value, at=time.time())
    return _cache["hash"]


def _resume_pdf():
    import boto3
    return boto3.client("s3").get_object(Bucket=BUCKET, Key=KEY)["Body"].read()


def _reply(status, message):
    return {"statusCode": status, "headers": {"content-type": "application/json", "cache-control": "no-store"},
            "body": json.dumps({"message": message})}


def _visitor(event):
    headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
    ip = (headers.get("x-forwarded-for") or "").split(",")[0].strip() or event.get("requestContext", {}).get("http", {}).get("sourceIp")
    return ip, headers.get("user-agent", "")


def _log(result, event):
    ip, agent = _visitor(event)
    print(json.dumps({"event": "resume_download", "result": result, "ip": ip, "user_agent": agent}))


def handler(event, context=None, stored_hash=None, load_pdf=None, sleep=time.sleep):
    if event.get("requestContext", {}).get("http", {}).get("method") != "POST":
        return _reply(405, "Use POST.")
    body = event.get("body") or ""
    if event.get("isBase64Encoded"):
        body = base64.b64decode(body).decode("utf-8", "replace")
    try:
        password = json.loads(body).get("password", "")
    except (ValueError, AttributeError):
        password = ""
    if not isinstance(password, str) or not password or len(password) > 200:
        _log("bad_request", event)
        return _reply(400, "Send the password.")

    if not check_password(password, stored_hash if stored_hash is not None else _stored_hash()):
        _log("wrong_password", event)
        sleep(FAIL_DELAY)
        return _reply(401, "Wrong password.")

    pdf = (load_pdf or _resume_pdf)()
    _log("downloaded", event)
    return {
        "statusCode": 200,
        "headers": {
            "content-type": "application/pdf",
            "content-disposition": 'attachment; filename="%s"' % FILENAME,
            "cache-control": "no-store",
        },
        "isBase64Encoded": True,
        "body": base64.b64encode(pdf).decode(),
    }

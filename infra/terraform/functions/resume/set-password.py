#!/usr/bin/env python3
"""Set or change the resume download password.

Asks for the password (it isn't shown, saved or put in your shell history), hashes it the same way the
function checks it, and stores only the hash in Parameter Store. Changing it takes effect within about
5 minutes; anyone with the old password can no longer download.

    python3 infra/terraform/functions/resume/set-password.py    # signed in with AWS_PROFILE=pittman-tf
"""
import getpass
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from handler import PARAM, hash_password  # noqa: E402

first = getpass.getpass("New resume password: ")
if len(first) < 12:
    sys.exit("Use at least 12 characters (a few random words works well).")
if getpass.getpass("Again: ") != first:
    sys.exit("The two didn't match; nothing was changed.")

subprocess.run(
    ["aws", "ssm", "put-parameter", "--name", PARAM, "--type", "SecureString", "--overwrite",
     "--value", hash_password(first), "--region", "us-east-1"],
    check=True, stdout=subprocess.DEVNULL,
)
print(f"Saved. The function picks it up within about 5 minutes ({PARAM}).")

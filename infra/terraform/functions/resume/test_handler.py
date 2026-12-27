import base64
import json

import handler as h

STORED = h.hash_password("correct horse battery", n=2**10)  # cheaper scrypt settings keep the tests fast


def post(body, ip="203.0.113.9"):
    return {"requestContext": {"http": {"method": "POST", "sourceIp": "10.0.0.1"}},
            "headers": {"X-Forwarded-For": f"{ip}, 10.0.0.1", "User-Agent": "test-browser"},
            "body": json.dumps(body)}


def run(event, **kw):
    return h.handler(event, stored_hash=STORED, load_pdf=lambda: b"%PDF-1.7 resume", sleep=lambda s: None, **kw)


def test_right_password_returns_the_pdf(capsys):
    r = run(post({"password": "correct horse battery"}))
    assert r["statusCode"] == 200
    assert r["headers"]["content-type"] == "application/pdf"
    assert "attachment" in r["headers"]["content-disposition"]
    assert base64.b64decode(r["body"]) == b"%PDF-1.7 resume"
    line = json.loads(capsys.readouterr().out)
    assert line == {"event": "resume_download", "result": "downloaded", "ip": "203.0.113.9", "user_agent": "test-browser"}


def test_wrong_password_waits_and_is_refused():
    waited = []
    r = h.handler(post({"password": "wrong"}), stored_hash=STORED, load_pdf=lambda: b"x", sleep=waited.append)
    assert r["statusCode"] == 401
    assert waited == [h.FAIL_DELAY]


def test_only_post_with_a_password():
    assert run({"requestContext": {"http": {"method": "GET"}}})["statusCode"] == 405
    assert run(post({}))["statusCode"] == 400
    assert run({**post({}), "body": "not json"})["statusCode"] == 400
    assert run(post({"password": "x" * 500}))["statusCode"] == 400


def test_base64_bodies_from_cloudfront():
    event = post({"password": "correct horse battery"})
    event["body"] = base64.b64encode(event["body"].encode()).decode()
    event["isBase64Encoded"] = True
    assert run(event)["statusCode"] == 200


def test_hashes_check_out_and_bad_ones_never_match():
    assert h.check_password("correct horse battery", STORED)
    assert not h.check_password("correct horse batter", STORED)
    assert not h.check_password("anything", "not-a-hash")
    assert h.hash_password("same") != h.hash_password("same")  # a fresh salt each time

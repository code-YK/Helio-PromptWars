import os

# Tests must not depend on a developer's backend/.env: pin every setting they rely on.
# (Real environment variables win over .env, so these take precedence.)
os.environ["HELIO_OFFLINE"] = "true"
os.environ["HELIO_LLM_ENABLED"] = "false"
os.environ["HELIO_PROXY_SECRET"] = ""
os.environ["HELIO_DEFAULT_DATA_MODE"] = "live"
os.environ["HELIO_RATE_LIMIT_AI"] = "10/minute"

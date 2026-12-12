import json
import os
import boto3
from functools import lru_cache

@lru_cache(maxsize=1)
def get_settings():
    region = os.getenv("AWS_REGION", "ap-south-1")
    secret_name = os.getenv("AWS_SECRET_NAME", "file-management/app")
    # Local: boto3 reads the mounted IAM Identity Center profile.
    # EKS: boto3 uses the pod's IAM role via the default credential chain.
    session = boto3.session.Session(region_name=region)
    client = session.client("secretsmanager")
    response = client.get_secret_value(SecretId=secret_name)
    secret = json.loads(response["SecretString"])

    required = ["DB_HOST", "DB_NAME", "DB_USER", "DB_PASSWORD",
                "S3_BUCKET", "JWT_SECRET"]
    missing = [key for key in required if not secret.get(key)]
    if missing:
        raise RuntimeError("Missing keys in Secrets Manager secret: " + ", ".join(missing))

    secret.setdefault("DB_PORT", "3306")
    secret.setdefault("AWS_REGION", region)
    return secret

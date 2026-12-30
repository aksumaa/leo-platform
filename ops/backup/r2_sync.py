#!/usr/bin/env python3
"""Minimal Cloudflare R2 (S3-compatible) helper for encrypted PostgreSQL backups."""

from __future__ import annotations

import argparse
import os
import sys
from datetime import UTC, datetime, timedelta

import boto3
from botocore.config import Config


def client():
    endpoint = os.environ["S3_ENDPOINT_URL"].strip()
    access_key = os.environ["S3_ACCESS_KEY"].strip()
    secret_key = os.environ["S3_SECRET_KEY"].strip()
    region = os.environ.get("S3_REGION", "auto").strip() or "auto"
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=access_key,
        aws_secret_access_key=secret_key,
        region_name=region,
        config=Config(signature_version="s3v4"),
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    sub = parser.add_subparsers(dest="cmd", required=True)

    up = sub.add_parser("upload")
    up.add_argument("local_path")
    up.add_argument("bucket")
    up.add_argument("key")

    dl = sub.add_parser("download")
    dl.add_argument("bucket")
    dl.add_argument("key")
    dl.add_argument("local_path")

    pr = sub.add_parser("prune")
    pr.add_argument("bucket")
    pr.add_argument("prefix")
    pr.add_argument("--keep-days", type=int, default=30)

    ls = sub.add_parser("list")
    ls.add_argument("bucket")
    ls.add_argument("prefix", nargs="?", default="")

    args = parser.parse_args()
    s3 = client()

    if args.cmd == "upload":
        s3.upload_file(args.local_path, args.bucket, args.key)
        print(f"Uploaded s3://{args.bucket}/{args.key}")
    elif args.cmd == "download":
        s3.download_file(args.bucket, args.key, args.local_path)
        print(f"Downloaded s3://{args.bucket}/{args.key} -> {args.local_path}")
    elif args.cmd == "list":
        paginator = s3.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=args.bucket, Prefix=args.prefix):
            for obj in page.get("Contents", []):
                print(f"{obj['LastModified'].isoformat()} {obj['Size']} {obj['Key']}")
    elif args.cmd == "prune":
        cutoff = datetime.now(UTC) - timedelta(days=args.keep_days)
        paginator = s3.get_paginator("list_objects_v2")
        for page in paginator.paginate(Bucket=args.bucket, Prefix=args.prefix):
            for obj in page.get("Contents", []):
                if obj["LastModified"] < cutoff:
                    s3.delete_object(Bucket=args.bucket, Key=obj["Key"])
                    print(f"Pruned expired backup s3://{args.bucket}/{obj['Key']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
